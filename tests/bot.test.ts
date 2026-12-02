import {it,expect} from 'vitest';
import {Database} from '../apps/service/src/db';
import {Service} from '../apps/service/src/service';
import {handleUpdate,drainOutbox} from '../apps/service/src/bot';
it('skips a notification deleted while another delivery is awaiting its response',async()=>{
  const db=new Database(':memory:');const service=new Service(db,{} as any,{origin:'https://example.test',botId:'1',botName:'Bot',erasureKey:'test'.repeat(16)});
  db.enqueue('first','1',{text:'first'},0);db.enqueue('second','2',{text:'private'},0);const sent:string[]=[];
  await drainOutbox(service,async(user)=>{sent.push(user);if(user==='1')service.forget('2');});expect(sent).toEqual(['1']);db.close();
});
it('keeps linking private and retries notification failures without financial action',async()=>{
  const db=new Database(':memory:');let now=1000;const service=new Service(db,{} as any,{origin:'https://example.test',botId:'123',botName:'QoreThanksBot',erasureKey:'test'.repeat(16),now:()=>now});
  handleUpdate(service,{update_id:1,message:{from:{id:5},chat:{id:-9,type:'group'},text:'/link'}});expect(db.records('link')).toHaveLength(0);
  handleUpdate(service,{update_id:2,message:{from:{id:5},chat:{id:5,type:'private'},text:'/link'}});expect(db.records('link')).toHaveLength(1);
  await drainOutbox(service,async()=>{throw new Error('offline');});expect(db.intents()).toHaveLength(0);
  now+=6000;const sent:any[]=[];await drainOutbox(service,async(user,payload)=>{sent.push({user,payload});});
  expect(sent).toHaveLength(2);expect(sent[1].payload.reply_markup.inline_keyboard[0][0].url).toMatch(/^https:\/\/example.test\/link#[a-f0-9]{64}$/);expect(db.sql.prepare('SELECT * FROM outbox').all()).toHaveLength(0);db.close();
});
