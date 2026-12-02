import {afterEach,beforeEach,expect,it} from 'vitest';
import {createApp} from '../apps/service/src/api';
import {Database} from '../apps/service/src/db';
import {Service} from '../apps/service/src/service';
let db:Database,service:Service;
beforeEach(()=>{db=new Database(':memory:');service=new Service(db,{} as any,{origin:'http://localhost:3000',botId:'123',botName:'QoreThanksBot',erasureKey:'test'.repeat(16)});});
afterEach(()=>db.close());
it('rejects unauthenticated webhook delivery and repeated authenticated updates',async()=>{
  let calls=0;const app=createApp(service,{webhookSecret:'secret',onUpdate:()=>{calls++;}});
  const body=JSON.stringify({update_id:1});
  expect((await app.request('/api/telegram',{method:'POST',body,headers:{'content-type':'application/json'}})).status).toBe(401);
  for(let n=0;n<2;n++)expect((await app.request('/api/telegram',{method:'POST',body,headers:{'content-type':'application/json','x-telegram-bot-api-secret-token':'secret'}})).status).toBe(200);
  expect(calls).toBe(1);
});
it('does not expose checkout data without authorization',async()=>{
  const app=createApp(service,{});expect((await app.request('/api/tips/nope')).status).toBe(401);
});
it('blocks cross-origin writes and oversized bodies',async()=>{
  const app=createApp(service,{});
  expect((await app.request('/api/link/challenge',{method:'POST',headers:{origin:'https://evil.example','content-type':'application/json'},body:'{}'})).status).toBe(403);
  expect((await app.request('/api/link/challenge',{method:'POST',headers:{'content-type':'application/json'},body:'x'.repeat(70000)})).status).toBe(413);
});
it('limits unauthenticated API work',async()=>{
  const app=createApp(service,{});let response:Response|undefined;
  for(let n=0;n<65;n++)response=await app.request('/api/tips/missing/challenge',{method:'POST',body:'{}',headers:{'content-type':'application/json'}});
  expect(response?.status).toBe(429);
});
it('does not exhaust a shared proxy bucket through authenticated checkout polling',async()=>{
  const app=createApp(service,{});let calls=0;service.authorize=()=>{calls++;};service.checkoutView=()=>({id:'test'} as any);
  for(let n=0;n<70;n++)expect((await app.request('/api/tips/test',{headers:{authorization:'Bearer session'}})).status).toBe(200);
  expect(calls).toBe(140);
});
