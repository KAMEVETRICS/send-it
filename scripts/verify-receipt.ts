import {readFileSync} from 'node:fs';
import {QoreChain} from '../packages/core/src/chain';
import {receiptExitCode} from '../packages/core/src/verify';
const file=process.argv.slice(2).find(a=>!a.startsWith('--'));
if(!file){console.error('Usage: npm run verify:receipt -- receipt.json [--secondary]');process.exitCode=2;}
else try{
  const receipt=JSON.parse(readFileSync(file,'utf8'));
  if(receipt.version!==1||typeof receipt.txHash!=='string'||typeof receipt.memo!=='string'||typeof receipt.sender!=='string'||typeof receipt.recipient!=='string'||typeof receipt.amountUqor!=='string')throw new Error('Invalid ReceiptV1');
  const chain=new QoreChain({secondary:process.argv.includes('--secondary')});
  const report=await chain.readProof(receipt);console.log(JSON.stringify({endpoint:chain.rpc,receipt,report},null,2));process.exitCode=receiptExitCode(report);
}catch{console.error('Unable to read a valid ReceiptV1 file.');process.exitCode=2;}
