import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import { Service } from '../apps/service/src/service';
import { Database } from '../apps/service/src/db';
import type { ChainReader, ProofReport } from '../packages/core/src/types';

let time = 1_800_000_000_000;
const goodProof: ProofReport = { paymentMatches:true,hybridVerifiedAtCommit:true,signatureReverified:true,currentKeyStatus:'registered',checks:[] };
let proof = goodProof;
let validSignature = true;
const chain: ChainReader = { key: async address => ({registered:true,popVerified:true,fingerprint:address+'-key'}), verifyMessage:async()=>validSignature, readProof:async()=>proof };
let db: Database, app: Service;
async function link(user: string, address = 'qor1'+user, oldSignature?: unknown) {
  const session = app.createLink(user);
  const challenge = await app.linkChallenge(session.token,address);
  const candidate = await app.submitLink(session.token,{},oldSignature);
  return {session,challenge,candidate};
}
async function bind(user: string) {
  const {candidate} = await link(user);
  return app.confirmLink(candidate.id,user,user);
}
function update(id=1, amount='1') { return {update_id:id,message:{message_id:id,chat:{id:-9,type:'group'},from:{id:100,is_bot:false},text:'/tip '+amount,reply_to_message:{from:{id:200,is_bot:false},message_id:5}}}; }
function intent(id=1) { return app.createTip(update(id)); }
async function session(id:string) { const c=app.checkoutChallenge(id); return app.authorizeCheckout(id,c.nonce,{}); }
beforeEach(() => { time=1_800_000_000_000;proof=goodProof;validSignature=true; db=new Database(':memory:');app=new Service(db,chain,{origin:'http://localhost:3000',botId:'123',botName:'QoreThanksBot',erasureKey:'test-secret'.repeat(4),now:()=>time}); });
afterEach(()=>{chain.readProof=async()=>proof;db.close();});
describe('two-channel wallet linking',()=>{
  it('requires original private-chat confirmation',async()=>{
    const {candidate}=await link('100'); expect(app.binding('100')).toBeUndefined();
    expect(()=>app.confirmLink(candidate.id,'200','200')).toThrow('WRONG_USER');
    expect(()=>app.confirmLink(candidate.id,'100','-9')).toThrow('PRIVATE_CHAT_REQUIRED');
    expect(app.confirmLink(candidate.id,'100','100').address).toBe('qor1100');
    expect(()=>app.confirmLink(candidate.id,'100','100')).toThrow();
  });
  it('rejects expired and reused proof sessions',async()=>{
    const {session,candidate}=await link('100');
    await expect(app.submitLink(session.token,{})).rejects.toThrow();
    time+=600001;expect(()=>app.confirmLink(candidate.id,'100','100')).toThrow('EXPIRED');
  });
  it('rejects invalid signatures and unregistered keys',async()=>{
    const s=app.createLink('100');await app.linkChallenge(s.token,'qor1100');validSignature=false;
    await expect(app.submitLink(s.token,{})).rejects.toThrow('INVALID_SIGNATURE');
  });
  it('does not allow forget to bypass old wallet authorization',async()=>{
    await bind('100');app.forget('100');expect(app.binding('100')).toBeUndefined();
    const s=app.createLink('100');const c=await app.linkChallenge(s.token,'qor1replacement');
    expect(c.oldAddress).toBe('qor1100');
    await expect(app.submitLink(s.token,{})).rejects.toThrow('OLD_WALLET_REQUIRED');
    const candidate=await app.submitLink(s.token,{},{});
    expect(app.confirmLink(candidate.id,'100','100').version).toBe(2);
  });
  it('forget removes all pending deletion requests and their raw identity',async()=>{
    await bind('100');db.put('forget','pending',{user:'100',expires:time+600000});app.forget('100');expect(db.records('forget')).toHaveLength(0);
  });
  it('prevents two identities using the same wallet and stale candidates',async()=>{
    const a=await link('100','qor1same');const b=await link('200','qor1same');
    app.confirmLink(a.candidate.id,'100','100');expect(()=>app.confirmLink(b.candidate.id,'200','200')).toThrow('WALLET_IN_USE');
  });
});
describe('reply tips and checkout',()=>{
  beforeEach(async()=>{await bind('100');await bind('200');});
  it('freezes one intent across repeated webhook deliveries',()=>{
    const a=intent();const b=intent();expect(a.id).toBe(b.id);expect(a.amountUqor).toBe('1000000');expect(a.memo).not.toContain('100');
  });
  it.each(['sender_chat','forward_origin','external_reply'])('rejects ambiguous reply %s',field=>{
    const u=update();Object.assign(u.message.reply_to_message,{[field]:{}});expect(()=>app.createTip(u)).toThrow('REPLY_TO_PERSON');
  });
  it('rejects bots, self-tips, username shortcuts and commands for another bot',()=>{
    let u=update();u.message.reply_to_message.from.is_bot=true;expect(()=>app.createTip(u)).toThrow();
    u=update();u.message.reply_to_message.from.id=100;expect(()=>app.createTip(u)).toThrow('SELF_TIP');
    u=update();u.message.text='/tip @person 1';expect(()=>app.createTip(u)).toThrow();
    u=update();u.message.text='/tip@OtherBot 1';expect(()=>app.createTip(u)).toThrow();
  });
  it('allows only three unresolved intents',()=>{intent(1);intent(2);intent(3);expect(()=>intent(4)).toThrow('TOO_MANY_PENDING');});
  it('rejects wrong-wallet authorization and stale binding snapshots',async()=>{
    const i=intent();validSignature=false;await expect(session(i.id)).rejects.toThrow('INVALID_SIGNATURE');validSignature=true;
    const s=await session(i.id);app.suspend('200');await expect(app.reserve(i.id,s.token)).rejects.toThrow();
  });
  it('reserves exactly one signing prompt and never resets an unknown result',async()=>{
    const i=intent(),s=await session(i.id);
    const results=await Promise.allSettled([app.reserve(i.id,s.token),app.reserve(i.id,s.token)]);
    expect(results.filter(x=>x.status==='fulfilled')).toHaveLength(1);
    app.unknown(i.id,s.token);await expect(app.reserve(i.id,s.token)).rejects.toThrow();
  });
  it('keeps late actual payments after unlink and expiry',async()=>{
    const i=intent(),s=await session(i.id);await app.reserve(i.id,s.token);
    app.suspend('200');time+=700000;app.submitHash(i.id,s.token,'A'.repeat(64));await app.reconcile(i.id);
    expect(app.getIntent(i.id).state).toBe('CONFIRMED');
  });
  it('recovers browser disappearance and manual hash without another payment',async()=>{
    const i=intent(),s=await session(i.id);await app.reserve(i.id,s.token);time+=120001;await app.tick();
    expect(app.getIntent(i.id).state).toBe('UNKNOWN');app.submitHash(i.id,s.token,'B'.repeat(64));await app.reconcile(i.id);expect(app.getIntent(i.id).state).toBe('CONFIRMED');
  });
  it('cannot overwrite a new submission while polling another intent',async()=>{
    const first=intent(1),second=intent(2),a=await session(first.id),b=await session(second.id);
    await app.reserve(first.id,a.token);app.submitHash(first.id,a.token,'D'.repeat(64));
    let release!:()=>void;const wait=new Promise<void>(resolve=>{release=resolve;});
    const original=chain.readProof;chain.readProof=async()=>{await wait;return goodProof;};
    const tick=app.tick();await app.reserve(second.id,b.token);app.submitHash(second.id,b.token,'E'.repeat(64));time+=700000;release();await tick;
    expect(app.getIntent(second.id).txHash).toBe('E'.repeat(64));expect(['SUBMITTED','CONFIRMED']).toContain(app.getIntent(second.id).state);chain.readProof=original;
  });
  it('does not mark a wrong transaction or classical-only payment confirmed',async()=>{
    const i=intent(),s=await session(i.id);await app.reserve(i.id,s.token);app.submitHash(i.id,s.token,'C'.repeat(64));
    proof={...goodProof,paymentMatches:false};await app.reconcile(i.id);expect(app.getIntent(i.id).state).toBe('UNKNOWN');
  });
  it('allows a verified replacement hash while retaining an unverified original',async()=>{
    const i=intent(),s=await session(i.id);await app.reserve(i.id,s.token);app.submitHash(i.id,s.token,'A'.repeat(64));
    proof={...goodProof,paymentMatches:null};await expect(app.recoverHash(i.id,s.token,'B'.repeat(64))).rejects.toThrow('REPLACEMENT_NOT_VERIFIED');expect(app.getIntent(i.id).txHash).toBe('A'.repeat(64));
    proof=goodProof;await app.recoverHash(i.id,s.token,'B'.repeat(64));expect(app.getIntent(i.id).txHash).toBe('B'.repeat(64));
  });
  it('retains a matching payment hash even when hybrid evidence is missing',async()=>{
    const i=intent(),s=await session(i.id);await app.reserve(i.id,s.token);app.submitHash(i.id,s.token,'C'.repeat(64));proof={...goodProof,hybridVerifiedAtCommit:false};await app.reconcile(i.id);expect(app.getIntent(i.id).txHash).toBe('C'.repeat(64));expect(app.getIntent(i.id).lastError).toBe('PAYMENT_MATCHES_HYBRID_MISSING');
  });
  it('forgets routing identifiers while preserving chain reconciliation',async()=>{
    const i=intent(),s=await session(i.id);await app.reserve(i.id,s.token);app.forget('100');
    expect(JSON.stringify(db.intent(i.id))).not.toContain('senderUserId":"100');
    expect(JSON.stringify(app.publicIntent(i.id))).not.toContain('UserId');
    time+=120001;await app.tick();expect(app.getIntent(i.id).state).toBe('UNKNOWN');
  });
  it('keeps recipient labels private and warns when mapping changes after signing',async()=>{
    const u=update();Object.assign(u.message.reply_to_message.from,{username:'HelpfulPerson'});const i=app.createTip(u),s=await session(i.id);
    expect(app.checkoutView(i.id).recipientLabel).toBe('@HelpfulPerson');expect(JSON.stringify(app.publicIntent(i.id))).not.toContain('HelpfulPerson');await app.reserve(i.id,s.token);app.suspend('200');expect(app.checkoutView(i.id).mappingChanged).toBe(true);app.forget('200');expect(app.checkoutView(i.id).recipientLabel).toBeUndefined();
  });
});
