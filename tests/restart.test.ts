import {it,expect} from 'vitest';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Database} from '../apps/service/src/db';
import {Service} from '../apps/service/src/service';
import type {ChainReader} from '../packages/core/src/types';
it('reopens SQLite and recovers an abandoned signing reservation',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'qorethanks-test-')),path=join(directory,'state.sqlite');let now=1000;
  const chain:ChainReader={key:async()=>({registered:true,popVerified:true,fingerprint:'key'}),verifyMessage:async()=>true,readProof:async()=>({paymentMatches:true,hybridVerifiedAtCommit:true,signatureReverified:null,currentKeyStatus:'unknown',checks:[]})};
  const config={origin:'https://example.test',botId:'123',botName:'ThanksBot',erasureKey:'test'.repeat(16),now:()=>now};
  let db=new Database(path),service=new Service(db,chain,config);
  try{
    for(const id of ['1','2'])db.saveBinding({telegramUserId:id,address:'qor1'+id,version:1,pqKeyFingerprint:'key',status:'active',publicRecognition:false});
    const intent=service.createTip({update_id:1,message:{text:'/tip 1',from:{id:1},reply_to_message:{from:{id:2}}}});
    const challenge=service.checkoutChallenge(intent.id),auth=await service.authorizeCheckout(intent.id,challenge.nonce,{});await service.reserve(intent.id,auth.token);db.close();
    now+=120001;db=new Database(path);service=new Service(db,chain,config);await service.tick();expect(service.getIntent(intent.id).state).toBe('UNKNOWN');
    service.submitHash(intent.id,auth.token,'F'.repeat(64));await service.reconcile(intent.id);expect(service.getIntent(intent.id).state).toBe('CONFIRMED');
    expect(db.receipt(intent.id)?.txHash).toBe('F'.repeat(64));
  }finally{db.close();rmSync(directory,{recursive:true,force:true});}
});
