import {randomBytes} from 'node:crypto';
import {Bot} from 'grammy';
import {DomainError} from '../../../packages/core/src/types';
import type {Service} from './service';
const privacy='We retain operational Telegram IDs and wallet bindings, never message bodies. /forget removes your mapping and notifications but retains a private keyed identity hash, old wallet and version to prevent wallet replacement without authorization. /erase uses your old wallet signature and Telegram confirmation to remove that retained record. Public blockchain history cannot be erased.';
const friendly:Record<string,string>={REPLY_TO_PERSON:'Reply directly to a normal person’s message. Forwarded, anonymous and bot messages cannot be tipped.',SELF_TIP:'Choose a message from someone else.',TIP_USAGE:'Reply to their message with /tip 1. Use 0.000001–10 test QOR.',INVALID_AMOUNT:'Use 0.000001–10 test QOR, with at most six decimal places.',SENDER_NOT_LINKED:'Open this bot privately and use /link first.',RECIPIENT_NOT_LINKED:'The recipient has not linked a wallet. Invite them to open this bot privately and use /link. No payment was created.',TOO_MANY_PENDING:'You have three unresolved tips. Check your existing tips before creating another.',RATE_LIMITED:'Please wait a minute before creating another tip.'};
export function handleUpdate(service:Service,update:unknown){
  const u=update as any,m=u?.message,cb=u?.callback_query;
  const queue=(chat:string,text:string,extra:object={})=>service.db.enqueue(`update:${u.update_id}:${chat}`,chat,{text,...extra},service.now());
  if(cb){
    const user=String(cb.from?.id),chat=String(cb.message?.chat?.id);if(cb.message?.chat?.type!=='private'||chat!==user)return;
    try{
      if(typeof cb.data==='string'&&cb.data.startsWith('link:'))service.confirmLink(cb.data.slice(5),user,chat);
      else if(typeof cb.data==='string'&&cb.data.startsWith('forget:')){const id=cb.data.slice(7),request=service.db.get<{user:string;expires:number}>('forget',id);if(request?.user===user&&request.expires>service.now()){service.forget(user);service.db.delete('forget',id);queue(chat,'Mapping and notifications removed. The private authorization record remains; /erase can remove it with your old wallet.');}}
    }catch(error){queue(chat,error instanceof DomainError?error.code:'Confirmation failed. Start /link again.');}return;
  }
  if(!m?.from||m.from.is_bot||!Number.isSafeInteger(m.from.id)||typeof m.text!=='string')return;
  const user=String(m.from.id),chat=String(m.chat?.id),isPrivate=m.chat?.type==='private'&&chat===user;
  const command=/^\/(\w+)(?:@([\w]+))?(?:\s|$)/.exec(m.text);if(!command||command[2]&&command[2].toLowerCase()!==service.config.botName.toLowerCase())return;
  try{
    if(command[1]==='tip'){service.createTip(u);queue(chat,'Review your tip in our private chat. Open the bot if you have not started it yet.',{reply_markup:{inline_keyboard:[[{text:'Open Send It',url:`https://t.me/${service.config.botName}?start=tips`}]]}});return;}
    if(!isPrivate){queue(chat,'Please use this command in our private chat.');return;}
    switch(command[1]){
      case 'start':case 'help':{
        service.db.put('contact',user,{started:true});queue(chat,'Send It • Diana testnet\n/link connects your QoreX wallet. Then reply /tip 1 to a helpful message. Every transfer needs your wallet approval. /privacy explains storage.');
        for(const i of service.db.intents())if(i.senderUserId===user&&['CREATED','SIGNING','SUBMITTED','UNKNOWN'].includes(i.state))service.db.enqueue(`resume:${u.update_id}:${i.id}`,user,{text:`Tip status: ${i.state}`,reply_markup:{inline_keyboard:[[{text:'Open tip',url:`${service.config.origin}/tip/${i.id}`}]]}},service.now());break;
      }
      case 'link':case 'erase':{const link=service.createLink(user,command[1]==='erase'?'erase':'link');queue(chat,'Open this link, prove wallet ownership, then compare the code here before confirming. Link expires in 10 minutes.',{reply_markup:{inline_keyboard:[[{text:command[1]==='erase'?'Authorize erasure':'Link QoreX wallet',url:link.url}]]}});break;}
      case 'unlink':service.suspend(user);queue(chat,'Wallet mapping suspended. Already signed payments may still settle. /link requires your old wallet to replace it.');break;
      case 'privacy':queue(chat,privacy);break;
      case 'forget':{const id=randomBytes(12).toString('hex');service.db.put('forget',id,{user,expires:service.now()+600000});queue(chat,privacy+'\nRemove your mapping and stop notifications now?',{reply_markup:{inline_keyboard:[[{text:'Remove mapping',callback_data:`forget:${id}`}]]}});break;}
      default:queue(chat,'Use /link, /tip, /privacy, /unlink, /forget or /erase.');
    }
  }catch(error){queue(chat,error instanceof DomainError?(friendly[error.code]??error.code):'Could not create that request. Please try again.');}
}
export function telegramSender(token:string){const bot=new Bot(token);return async(user:string,payload:any)=>{const {text,...options}=payload;await bot.api.sendMessage(user,text,{...options,link_preview_options:{is_disabled:true}});};}
export async function drainOutbox(service:Service,send:(user:string,payload:unknown)=>Promise<void>){
  const rows=service.db.sql.prepare('SELECT * FROM outbox WHERE available_at<=? ORDER BY available_at LIMIT 20').all(service.now()) as {id:string;user_id:string;payload:string;attempts:number}[];
  for(const row of rows){if(!service.db.sql.prepare('SELECT id FROM outbox WHERE id=?').get(row.id))continue;try{await send(row.user_id,JSON.parse(row.payload));service.db.sql.prepare('DELETE FROM outbox WHERE id=?').run(row.id);}catch{service.db.sql.prepare('UPDATE outbox SET attempts=attempts+1,available_at=? WHERE id=?').run(service.now()+Math.min(3600000,5000*2**Math.min(row.attempts,10)),row.id);}}
}
