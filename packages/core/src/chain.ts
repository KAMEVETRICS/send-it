import {createHash} from 'node:crypto';
import {fetchPqKeyStatus,inspectTransaction,verifyMessageWithChain} from '@qorechain/qoresign/network';
import {MsgSend} from 'cosmjs-types/cosmos/bank/v1beta1/tx';
import {CHAIN,requireThat,type ChainReader,type KeyStatus,type ProofReport,type ReceiptV1} from './types';
import {verifyEvidence,type TxEvidence} from './verify';
export class QoreChain implements ChainReader {
  readonly rest:string;readonly rpc:string;readonly fetch:typeof fetch;
  constructor(opts:{fetch?:typeof fetch;secondary?:boolean}={}){
    const suffix=opts.secondary?'-2':'';this.rest=`https://api-testnet${suffix}.qore.host`;this.rpc=`https://rpc-testnet${suffix}.qore.host`;
    this.fetch=opts.fetch??((url,init)=>fetch(url,{...init,signal:AbortSignal.timeout(12000)}));
  }
  async assertNetwork(){const r=await this.fetch(`${this.rpc}/status`);requireThat(r.ok,'NETWORK_UNAVAILABLE',503);const data=await r.json();requireThat(data?.result?.node_info?.network===CHAIN,'WRONG_CHAIN');}
  async key(address:string):Promise<KeyStatus>{
    await this.assertNetwork();const key=await fetchPqKeyStatus({rest:this.rest,fetch:this.fetch as any,address});
    return {registered:key.registered&&key.keyType==='hybrid'&&key.algorithmId===1,fingerprint:key.publicKey?createHash('sha256').update(key.publicKey).digest('hex'):'',popVerified:key.possessionProven===true};
  }
  async verifyMessage(address:string,data:string,signature:unknown):Promise<boolean>{
    try{
      const s=signature as any;requireThat(s?.signatureType==='ml-dsa-87-hybrid'&&s.pq?.algorithmId===1&&typeof s.pq.signature==='string'&&typeof s.classical?.publicKey==='string'&&typeof s.classical.signature==='string','INVALID_SIGNATURE');
      await this.assertNetwork();const result=await verifyMessageWithChain({rest:this.rest,fetch:this.fetch as any,chainId:CHAIN,signer:address,data,requirePq:true,signature:{signatureType:'ml-dsa-87-hybrid',classical:{keyType:s.classical.keyType,publicKey:s.classical.publicKey,signature:s.classical.signature},pq:{algorithmId:1,signature:s.pq.signature}}});return result.possessionProven===true;
    }catch{return false;}
  }
  async evidence(hash:string):Promise<TxEvidence|null>{
    requireThat(/^[a-fA-F0-9]{64}$/.test(hash),'INVALID_HASH');await this.assertNetwork();
    const tx=await inspectTransaction({rest:this.rest,rpc:this.rpc,chainId:CHAIN,txhash:hash,fetch:this.fetch as any});if(!tx)return null;
    const messages=tx.messages.map(m=>{if(m.typeUrl!=='/cosmos.bank.v1beta1.MsgSend')return {type:m.typeUrl,sender:'',recipient:'',coins:[]};const decoded=MsgSend.decode(Buffer.from(m.value,'base64'));return {type:m.typeUrl,sender:decoded.fromAddress,recipient:decoded.toAddress,coins:decoded.amount};});
    const hybrid=tx.code===0&&tx.height>0n&&tx.pqLayer.present&&tx.pqLayer.count===1&&tx.pqLayer.algorithmId===1;
    // Current-key failure cannot adjudicate a historical signature after rotation.
    const reverified=tx.pqLayer.verified===true&&tx.classicalSignatureValid===true?true:null;
    return {chainId:CHAIN,txHash:tx.txhash,height:tx.height.toString(),code:tx.code,memo:tx.memo,messages,hybridAtCommit:hybrid,signatureReverified:reverified,currentKeyStatus:tx.pqLayer.verified?'Current registered key verifies this transaction':tx.pqLayer.reason??'Historical key verification unavailable'};
  }
  async readProof(receipt:ReceiptV1):Promise<ProofReport>{try{return verifyEvidence(receipt,await this.evidence(receipt.txHash));}catch{return verifyEvidence(receipt,null);}}
  async proofByHash(hash:string){const e=await this.evidence(hash);requireThat(e,'TRANSACTION_NOT_FOUND',404);const m=e.messages[0];requireThat(e.messages.length===1&&m.type==='/cosmos.bank.v1beta1.MsgSend'&&m.coins.length===1&&m.coins[0].denom==='uqor','NOT_A_SINGLE_QOR_TRANSFER');
    const receipt:ReceiptV1={version:1,chainId:CHAIN,txHash:e.txHash,sender:m.sender,recipient:m.recipient,amountUqor:m.coins[0].amount,denom:'uqor',memo:e.memo,blockHeight:e.height};return {receipt,report:verifyEvidence(receipt,e)};
  }
}
