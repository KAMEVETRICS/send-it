import { createHash,createHmac,randomBytes } from 'node:crypto';
import { Database,type StoredIntent } from './db';
import { CHAIN,DomainError,requireThat,type Binding,type ChainReader,type ReceiptV1,type TipIntent } from '../../../packages/core/src/types';
import { parseQor,formatQor } from '../../../packages/core/src/amount';
const random=()=>randomBytes(32).toString('hex');
const digest=(text:string)=>createHash('sha256').update(text).digest('hex');
const unresolved=new Set(['CREATED','SIGNING','SUBMITTED','UNKNOWN']);
interface LinkSession {user:string;expires:number;version:number;oldAddress?:string;operation:'link'|'erase';address?:string;challenge?:string;oldChallenge?:string;fingerprint?:string;candidate?:string;code?:string;used?:boolean;}
interface Checkout {intentId:string;nonce:string;message:string;expires:number;authorized?:boolean;}
interface Tombstone {address:string;version:number;}
export interface Config {origin:string;botId:string;botName:string;erasureKey:string;now?:()=>number;}
export class Service {
  readonly now:()=>number;
  constructor(readonly db:Database,readonly chain:ChainReader,readonly config:Config){this.now=config.now??Date.now;}
  private identity(user:string){return createHmac('sha256',this.config.erasureKey).update(user).digest('hex');}
  binding(user:string){return this.db.binding(user);}
  private previous(user:string):Tombstone|undefined{const b=this.binding(user);return b?{address:b.address,version:b.version}:this.db.get<Tombstone>('tombstone',this.identity(user));}
  createLink(user:string,operation:'link'|'erase'='link'){
    const token=random(),old=this.previous(user);if(operation==='erase')requireThat(old,'NO_PREVIOUS_WALLET');
    this.db.put('link',digest(token),{user,expires:this.now()+600000,version:old?.version??0,oldAddress:old?.address,operation} satisfies LinkSession);
    return {token,url:`${this.config.origin}/link#${token}`};
  }
  private link(token:string){const row=this.db.get<LinkSession>('link',digest(token));requireThat(row&&!row.used,'LINK_USED_OR_INVALID',401);requireThat(row.expires>this.now(),'EXPIRED');return row;}
  async linkChallenge(token:string,address:string){
    const row=this.link(token);requireThat(typeof address==='string'&&address.startsWith('qor1')&&address.length<100,'INVALID_ADDRESS');requireThat(!row.candidate,'ALREADY_SUBMITTED');
    if(row.challenge){requireThat(row.address===address,'CHALLENGE_ALREADY_BOUND');return {message:row.challenge,oldMessage:row.oldChallenge,oldAddress:row.oldAddress,operation:row.operation};}
    if(row.operation==='erase')requireThat(address===row.oldAddress,'OLD_WALLET_REQUIRED');
    const key=await this.chain.key(address);requireThat(key.registered&&key.popVerified,'PQ_INITIALIZATION_REQUIRED');
    const make=(wallet:string,op:string)=>JSON.stringify({domain:'qthanks:v1',origin:this.config.origin,botId:this.config.botId,chainId:CHAIN,operation:op,address:wallet,candidate:address,identity:this.identity(row.user),nonce:random(),issuedAt:this.now(),expiresAt:row.expires});
    return this.db.transaction(()=>{const fresh=this.link(token);requireThat(!fresh.challenge,'CHALLENGE_ALREADY_BOUND');fresh.address=address;fresh.fingerprint=key.fingerprint;fresh.challenge=make(address,row.operation);if(row.oldAddress&&row.oldAddress!==address)fresh.oldChallenge=make(row.oldAddress,'authorize-relink');this.db.put('link',digest(token),fresh);return {message:fresh.challenge,oldMessage:fresh.oldChallenge,oldAddress:fresh.oldAddress,operation:fresh.operation};});
  }
  async submitLink(token:string,signature:unknown,oldSignature?:unknown){
    const row=this.link(token);requireThat(row.challenge&&row.address&&!row.candidate,'CHALLENGE_REQUIRED');
    requireThat(await this.chain.verifyMessage(row.address,row.challenge,signature),'INVALID_SIGNATURE');
    if(row.oldChallenge){requireThat(oldSignature,'OLD_WALLET_REQUIRED');requireThat(await this.chain.verifyMessage(row.oldAddress!,row.oldChallenge,oldSignature),'INVALID_OLD_SIGNATURE');}
    const key=await this.chain.key(row.address);requireThat(key.registered&&key.popVerified&&key.fingerprint===row.fingerprint,'KEY_CHANGED');
    return this.db.transaction(()=>{const fresh=this.link(token);requireThat(!fresh.candidate&&fresh.challenge===row.challenge,'LINK_USED_OR_INVALID');fresh.candidate=randomBytes(16).toString('hex');fresh.code=randomBytes(3).toString('hex').toUpperCase();this.db.put('link',digest(token),fresh);this.db.put('candidate',fresh.candidate,{linkHash:digest(token)});
      this.db.enqueue(`link:${fresh.candidate}`,fresh.user,{text:`${fresh.operation==='erase'?'Erase retained authorization':'Link this wallet'}?\n${fresh.address}\nKey: ${fresh.fingerprint?.slice(0,16)}\nComparison code: ${fresh.code}\nOnly confirm if this matches the page you opened.`,reply_markup:{inline_keyboard:[[{text:'Confirm '+fresh.code,callback_data:`link:${fresh.candidate}`}]]}},this.now());return {id:fresh.candidate,comparisonCode:fresh.code};});
  }
  confirmLink(id:string,user:string,chat:string):Binding{
    return this.db.transaction(()=>{requireThat(user===chat,'PRIVATE_CHAT_REQUIRED');const candidate=this.db.get<{linkHash:string}>('candidate',id);requireThat(candidate,'INVALID_CANDIDATE');const row=this.db.get<LinkSession>('link',candidate.linkHash);requireThat(row&&!row.used&&row.candidate===id,'LINK_USED_OR_INVALID');requireThat(row.user===user,'WRONG_USER');requireThat(row.expires>this.now(),'EXPIRED');
      const old=this.previous(user);requireThat((old?.version??0)===row.version&&(old?.address??undefined)===row.oldAddress,'BINDING_CHANGED');const owner=this.db.addressOwner(row.address!);requireThat(!owner||owner===user,'WALLET_IN_USE');this.invalidateCreated(user);
      const binding:Binding={telegramUserId:user,address:row.address!,version:row.version+1,pqKeyFingerprint:row.fingerprint!,status:'active',publicRecognition:false};
      if(row.operation==='erase'){this.forgetInternal(user);this.db.delete('tombstone',this.identity(user));}else{this.db.saveBinding(binding);this.db.delete('tombstone',this.identity(user));}
      // Consume by deletion, including raw identity and challenge material.
      this.db.delete('link',candidate.linkHash);this.db.delete('candidate',id);
      this.db.enqueue(`confirmed:${id}`,user,{text:row.operation==='erase'?'Retained authorization erased. Public chain history remains.':'Wallet linked. Reply /tip 1 to a helpful message.'},this.now());return binding;});
  }
  private invalidateCreated(user:string){for(const i of this.db.intents())if(i.state==='CREATED'&&(i.senderUserId===user||i.recipientUserId===user)){i.state='INVALIDATED';this.db.updateIntent(i);}}
  suspend(user:string){this.db.transaction(()=>{const b=this.binding(user);if(b){b.status='suspended';this.db.saveBinding(b);}this.invalidateCreated(user);});}
  private forgetInternal(user:string){
    const old=this.previous(user);if(old)this.db.put('tombstone',this.identity(user),old);this.invalidateCreated(user);this.db.sql.prepare('DELETE FROM bindings WHERE user_id=?').run(user);this.db.sql.prepare('DELETE FROM outbox WHERE user_id=?').run(user);
    for(const {id,data} of this.db.records<LinkSession>('link'))if(data.user===user){this.db.delete('link',id);if(data.candidate)this.db.delete('candidate',data.candidate);}this.db.delete('contact',user);
    for(const {id,data} of this.db.records<{user:string}>('forget'))if(data.user===user)this.db.delete('forget',id);
    for(const i of this.db.intents()){if(i.senderUserId===user||i.recipientUserId===user)delete i.recipientLabel;if(i.senderUserId===user)delete i.senderUserId;if(i.recipientUserId===user)delete i.recipientUserId;this.db.updateIntent(i);}
  }
  forget(user:string){this.db.transaction(()=>this.forgetInternal(user));}
  createTip(update:unknown):TipIntent{
    const u=update as any,m=u?.message,r=m?.reply_to_message;
    requireThat(Number.isSafeInteger(u?.update_id)&&m&&Number.isSafeInteger(m.from?.id)&&!m.from?.is_bot&&!m.sender_chat&&!m.forward_origin&&!m.external_reply,'REPLY_TO_PERSON');
    requireThat(r&&Number.isSafeInteger(r.from?.id)&&!r.from.is_bot&&!r.sender_chat&&!r.forward_origin&&!r.external_reply,'REPLY_TO_PERSON');
    const sender=String(m.from.id),recipient=String(r.from.id);requireThat(sender!==recipient,'SELF_TIP');
    const match=/^\/tip(?:@([a-zA-Z0-9_]+))? ([0-9.]+)$/.exec(m.text??'');requireThat(match&&(!match[1]||match[1].toLowerCase()===this.config.botName.toLowerCase()),'TIP_USAGE');
    let amount:string;try{amount=parseQor(match[2]).toString();}catch{throw new DomainError('INVALID_AMOUNT');}
    return this.db.transaction(()=>{
      const existing=this.db.byUpdate(String(u.update_id));if(existing)return this.dto(existing);
      const a=this.binding(sender),b=this.binding(recipient);requireThat(a?.status==='active','SENDER_NOT_LINKED');requireThat(b?.status==='active','RECIPIENT_NOT_LINKED');
      const intents=this.db.intents().filter(i=>i.senderUserId===sender);requireThat(intents.filter(i=>unresolved.has(i.state)).length<3,'TOO_MANY_PENDING');requireThat(intents.filter(i=>i.createdAt>this.now()-60000).length<5,'RATE_LIMITED',429);
      const id=randomBytes(16).toString('hex');const i:StoredIntent={id,sourceUpdateId:String(u.update_id),chainId:CHAIN,sender:a.address,recipient:b.address,senderBindingVersion:a.version,recipientBindingVersion:b.version,amountUqor:amount,memo:`qthanks:v1:${id}`,expiresAt:new Date(this.now()+600000).toISOString(),state:'CREATED',senderUserId:sender,recipientUserId:recipient,createdAt:this.now(),senderFingerprint:a.pqKeyFingerprint,recipientFingerprint:b.pqKeyFingerprint};
      const label=r.from.username?'@'+r.from.username:r.from.first_name;
      if(typeof label==='string')i.recipientLabel=label.replace(/[\p{Cc}\p{Cf}]/gu,'').slice(0,80);
      this.db.updateIntent(i);this.db.enqueue(`tip:${id}`,sender,{text:`Review ${formatQor(amount)} test QOR. Your wallet will show the recipient and fee.`,reply_markup:{inline_keyboard:[[{text:'Review tip',url:`${this.config.origin}/tip/${id}`}]]}},this.now());return this.dto(i);
    });
  }
  getIntent(id:string):StoredIntent{const i=this.db.intent(id);requireThat(i,'NOT_FOUND',404);return i;}
  private dto(i:StoredIntent):TipIntent{const {id,sourceUpdateId,chainId,sender,recipient,senderBindingVersion,recipientBindingVersion,amountUqor,memo,expiresAt,state,txHash}=i;return {id,sourceUpdateId,chainId,sender,recipient,senderBindingVersion,recipientBindingVersion,amountUqor,memo,expiresAt,state,txHash};}
  publicIntent(id:string){const {sourceUpdateId,...safe}=this.dto(this.getIntent(id));return safe;}
  checkoutView(id:string){const i=this.getIntent(id);return {...this.publicIntent(id),recipientLabel:i.recipientLabel,mappingChanged:!this.current(i),paymentWarning:i.lastError==='PAYMENT_MATCHES_HYBRID_MISSING'?'Payment settled, but required hybrid evidence is missing. Do not send again.':undefined};}
  checkoutChallenge(id:string){
    const i=this.getIntent(id);requireThat(unresolved.has(i.state),'INTENT_CLOSED');const nonce=random(),expires=this.now()+600000;
    const message=JSON.stringify({domain:'qthanks:v1',origin:this.config.origin,botId:this.config.botId,operation:'checkout',chainId:CHAIN,intentId:id,sender:i.sender,recipient:i.recipient,amountUqor:i.amountUqor,memo:i.memo,nonce,expiresAt:expires});this.db.put('checkout',digest(nonce),{intentId:id,nonce,message,expires} satisfies Checkout);return {nonce,message,sender:i.sender};
  }
  async authorizeCheckout(id:string,nonce:string,signature:unknown){
    const c=this.db.get<Checkout>('checkout',digest(nonce));requireThat(c&&c.intentId===id&&c.expires>this.now()&&!c.authorized,'INVALID_CHALLENGE');const i=this.getIntent(id);requireThat(await this.chain.verifyMessage(i.sender,c.message,signature),'INVALID_SIGNATURE');
    return this.db.transaction(()=>{const fresh=this.db.get<Checkout>('checkout',digest(nonce));requireThat(fresh&&!fresh.authorized&&fresh.expires>this.now(),'INVALID_CHALLENGE');fresh.authorized=true;this.db.put('checkout',digest(nonce),fresh);const token=random();this.db.put('auth',digest(token),{intentId:id,expires:this.now()+86400000});return {token,intent:this.publicIntent(id)};});
  }
  authorize(id:string,token:string){const auth=this.db.get<{intentId:string;expires:number}>('auth',digest(token));requireThat(auth?.intentId===id&&auth.expires>this.now(),'UNAUTHORIZED',401);}
  private current(i:StoredIntent){const a=i.senderUserId?this.binding(i.senderUserId):undefined,b=i.recipientUserId?this.binding(i.recipientUserId):undefined;return a?.status==='active'&&b?.status==='active'&&a.address===i.sender&&b.address===i.recipient&&a.version===i.senderBindingVersion&&b.version===i.recipientBindingVersion;}
  async reserve(id:string,token:string){
    this.authorize(id,token);const before=this.getIntent(id);requireThat(before.state==='CREATED','ALREADY_STARTED');
    const [a,b]=await Promise.all([this.chain.key(before.sender),this.chain.key(before.recipient)]);const validKeys=a.registered&&a.popVerified&&a.fingerprint===before.senderFingerprint&&b.registered&&b.popVerified&&b.fingerprint===before.recipientFingerprint;
    const result=this.db.transaction(()=>{this.authorize(id,token);const i=this.getIntent(id);requireThat(i.state==='CREATED','ALREADY_STARTED');
      if(Date.parse(i.expiresAt)<=this.now()){i.state='EXPIRED';this.db.updateIntent(i);return {error:'EXPIRED'};}
      if(!this.current(i)||!validKeys){i.state='INVALIDATED';this.db.updateIntent(i);return {error:'BINDING_OR_KEY_CHANGED'};}
      i.state='SIGNING';i.signingAt=this.now();this.db.updateIntent(i);return {intent:this.publicIntent(id)};});requireThat(result.intent,result.error??'CANNOT_SIGN');return result.intent;
  }
  unknown(id:string,token:string){this.authorize(id,token);const i=this.getIntent(id);if(i.state==='SIGNING'){i.state='UNKNOWN';this.db.updateIntent(i);}}
  submitHash(id:string,token:string,hash:string){this.authorize(id,token);requireThat(/^[a-fA-F0-9]{64}$/.test(hash),'INVALID_HASH');const i=this.getIntent(id);requireThat(['SIGNING','SUBMITTED','UNKNOWN'].includes(i.state),'NOT_RECONCILABLE');requireThat(!i.txHash||i.txHash===hash.toUpperCase(),'HASH_ALREADY_RECORDED');i.txHash=hash.toUpperCase();i.state='SUBMITTED';this.db.updateIntent(i);}
  async recoverHash(id:string,token:string,hash:string){
    this.authorize(id,token);requireThat(/^[a-fA-F0-9]{64}$/.test(hash),'INVALID_HASH');const before=this.getIntent(id);
    if(!before.txHash||before.txHash===hash.toUpperCase()){this.submitHash(id,token,hash);return;}
    const report=await this.chain.readProof({...this.receipt(before),txHash:hash.toUpperCase()});requireThat(report.paymentMatches===true,'REPLACEMENT_NOT_VERIFIED');
    this.db.transaction(()=>{this.authorize(id,token);const current=this.getIntent(id);requireThat(['SUBMITTED','UNKNOWN'].includes(current.state)&&current.txHash===before.txHash,'STATE_CHANGED');current.txHash=hash.toUpperCase();current.state='SUBMITTED';delete current.lastError;this.db.updateIntent(current);});
  }
  receipt(i:StoredIntent):ReceiptV1{requireThat(i.txHash,'NO_HASH');return {version:1,chainId:CHAIN,txHash:i.txHash,sender:i.sender,recipient:i.recipient,amountUqor:i.amountUqor,denom:'uqor',memo:i.memo};}
  async reconcile(id:string){
    const before=this.getIntent(id);if(!before.txHash||!['SUBMITTED','UNKNOWN'].includes(before.state))return;const receipt=this.receipt(before);let report;try{report=await this.chain.readProof(receipt);}catch{return;}
    this.db.transaction(()=>{const i=this.getIntent(id);if(!['SUBMITTED','UNKNOWN'].includes(i.state)||i.txHash!==before.txHash)return;i.lastChecked=this.now();
      if(report.paymentMatches&&report.hybridVerifiedAtCommit){i.state='CONFIRMED';this.db.accept(id,receipt);for(const user of new Set([i.senderUserId,i.recipientUserId]))if(user)this.db.enqueue(`paid:${id}:${user}`,user,{text:`Confirmed: ${formatQor(i.amountUqor)} test QOR.\nVerify: ${this.config.origin}/proof/${i.txHash}`},this.now());}
      else if(report.committedFailure){i.state='FAILED';}else if(report.paymentMatches===true&&report.hybridVerifiedAtCommit===false){i.state='UNKNOWN';i.lastError='PAYMENT_MATCHES_HYBRID_MISSING';}
      else if(report.paymentMatches===false){i.state='UNKNOWN';i.lastError='EVIDENCE_MISMATCH';delete i.txHash;}this.db.updateIntent(i);});
  }
  async tick(){
    for(const snapshot of this.db.intents()){
      const i=this.getIntent(snapshot.id);
      if(i.state==='CREATED'&&Date.parse(i.expiresAt)<=this.now()){i.state='EXPIRED';this.db.updateIntent(i);}
      if(i.state==='SIGNING'&&this.now()-(i.signingAt??i.createdAt)>120000){i.state='UNKNOWN';this.db.updateIntent(i);}
      const interval=this.now()-(i.signingAt??i.createdAt)<60000?3000:15000;if(i.txHash&&this.now()-(i.lastChecked??0)>=interval)await this.reconcile(i.id);
    }
    for(const kind of ['link','checkout','auth'])for(const {id,data} of this.db.records<{expires:number}>(kind))if(data.expires<this.now()-86400000)this.db.delete(kind,id);
  }
}
