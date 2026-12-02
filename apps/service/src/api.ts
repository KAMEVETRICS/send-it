import { Hono } from 'hono';
import {bodyLimit} from 'hono/body-limit';
import {secureHeaders} from 'hono/secure-headers';
import {getConnInfo} from '@hono/node-server/conninfo';
import {timingSafeEqual,createHash} from 'node:crypto';
import {DomainError,requireThat} from '../../../packages/core/src/types';
import {QoreChain} from '../../../packages/core/src/chain';
import type { Service } from './service';
export function createApp(service:Service,options:{webhookSecret?:string;onUpdate?:(update:unknown)=>void;proofChain?:QoreChain}){
  const app=new Hono();const proofChain=options.proofChain??new QoreChain();
  app.use('*',secureHeaders({referrerPolicy:'no-referrer',contentSecurityPolicy:{defaultSrc:["'self'"],scriptSrc:["'self'"],styleSrc:["'self'"],imgSrc:["'self'",'data:'],connectSrc:["'self'"],frameAncestors:["'none'"],baseUri:["'none'"],formAction:["'self'"]}}));
  app.use('/api/*',bodyLimit({maxSize:65536,onError:c=>c.json({error:'BODY_TOO_LARGE'},413)}));
  const limits=new Map<string,{count:number;until:number}>();
  app.use('/api/*',async(c,next)=>{
    if(c.req.path==='/api/telegram'||c.req.path==='/api/health')return next();
    const now=service.now();for(const [key,value] of limits)if(value.until<=now)limits.delete(key);
    let address='local';try{address=getConnInfo(c).remote.address??'local';}catch{/* In-process tests have no socket. */}
    const match=/^\/api\/tips\/([^/]+)(?:\/(reserve|unknown|hash))?$/.exec(c.req.path),auth=c.req.header('authorization');
    const authenticated=!!match&&!!auth?.startsWith('Bearer ');
    if(authenticated){service.authorize(match![1],auth!.slice(7));address='session:'+createHash('sha256').update(auth!).digest('hex');}
    const entry=limits.get(address)??{count:0,until:now+60000};entry.count++;limits.set(address,entry);
    if(entry.count>(authenticated?120:60)||limits.size>10000)return c.json({error:'RATE_LIMITED'},429);await next();
  });
  app.use('/api/*',async(c,next)=>{c.header('Cache-Control','no-store');const origin=c.req.header('origin');if(c.req.method!=='GET'&&origin&&origin!==service.config.origin)return c.json({error:'ORIGIN_NOT_ALLOWED'},403);await next();});
  app.onError((error,c)=>{if(error instanceof DomainError)return c.json({error:error.code},error.status as any);return c.json({error:'REQUEST_FAILED'},503);});
  app.get('/api/health',c=>c.json({ok:true,chainId:'qorechain-diana',botConfigured:!!options.webhookSecret,botName:options.webhookSecret?service.config.botName:null,liveEvidence:false}));
  app.post('/api/telegram',async c=>{
    const expected=options.webhookSecret,actual=c.req.header('x-telegram-bot-api-secret-token')??'';
    requireThat(expected&&actual.length===expected.length&&timingSafeEqual(Buffer.from(actual),Buffer.from(expected)),'UNAUTHORIZED',401);
    const update=await c.req.json();requireThat(Number.isSafeInteger(update.update_id),'INVALID_UPDATE');
    // Handler has no network awaits: its durable effects and dedup marker complete in one event-loop turn.
    const seen=service.db.sql.prepare('SELECT id FROM updates WHERE id=?').get(String(update.update_id));
    if(!seen){options.onUpdate?.(update);service.db.sql.prepare('INSERT INTO updates VALUES (?,?)').run(String(update.update_id),service.now());}
    return c.json({ok:true});
  });
  app.post('/api/link/challenge',async c=>{const b=await c.req.json();requireThat(typeof b.token==='string'&&typeof b.address==='string','INVALID_REQUEST');return c.json(await service.linkChallenge(b.token,b.address));});
  app.post('/api/link/proof',async c=>{const b=await c.req.json();requireThat(typeof b.token==='string','INVALID_REQUEST');return c.json(await service.submitLink(b.token,b.signature,b.oldSignature));});
  app.post('/api/tips/:id/challenge',c=>c.json(service.checkoutChallenge(c.req.param('id'))));
  app.post('/api/tips/:id/authorize',async c=>{const b=await c.req.json();requireThat(typeof b.nonce==='string','INVALID_REQUEST');return c.json(await service.authorizeCheckout(c.req.param('id'),b.nonce,b.signature));});
  const token=(c:any)=>{const auth=c.req.header('authorization')??'';requireThat(auth.startsWith('Bearer '),'UNAUTHORIZED',401);return auth.slice(7);};
  app.get('/api/tips/:id',c=>{service.authorize(c.req.param('id'),token(c));return c.json(service.checkoutView(c.req.param('id')));});
  app.post('/api/tips/:id/reserve',async c=>c.json(await service.reserve(c.req.param('id'),token(c))));
  app.post('/api/tips/:id/unknown',c=>{service.unknown(c.req.param('id'),token(c));return c.json({ok:true});});
  app.post('/api/tips/:id/hash',async c=>{const b=await c.req.json();requireThat(typeof b.hash==='string','INVALID_HASH');await service.recoverHash(c.req.param('id'),token(c),b.hash);return c.json({ok:true});});
  app.get('/api/proof/:hash',async c=>c.json(await proofChain.proofByHash(c.req.param('hash'))));
  app.post('/api/verify',async c=>{const receipt=await c.req.json();requireThat(receipt?.version===1&&typeof receipt.txHash==='string'&&typeof receipt.sender==='string'&&typeof receipt.recipient==='string'&&typeof receipt.amountUqor==='string'&&typeof receipt.memo==='string','INVALID_RECEIPT');return c.json(await proofChain.readProof(receipt));});
  app.notFound(c=>c.json({error:'NOT_FOUND'},404));return app;
}
