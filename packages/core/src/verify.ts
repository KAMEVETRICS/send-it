import { CHAIN, type Check, type ProofReport, type ReceiptV1 } from './types';
export interface TxEvidence {
  chainId: string; txHash: string; height: string; code: number; memo: string;
  messages: { type: string; sender: string; recipient: string; coins: { amount: string; denom: string }[] }[];
  hybridAtCommit: boolean | null; signatureReverified: boolean | null; currentKeyStatus: string;
}
export function receiptExitCode(report:ProofReport):number {
  if(report.paymentMatches===false||report.hybridVerifiedAtCommit===false)return 1;
  return report.paymentMatches===true&&report.hybridVerifiedAtCommit===true?0:2;
}
export function verifyEvidence(receipt: ReceiptV1, evidence: TxEvidence | null): ProofReport {
  if (!evidence) return { paymentMatches: null, hybridVerifiedAtCommit: null, signatureReverified: null,
    currentKeyStatus: 'unavailable', checks: [{id:'transaction',status:'unknown',detail:'Transaction unavailable or not indexed. No payment conclusion.'}] };
  const checks: Check[] = [];
  const check = (id: string, pass: boolean, detail: string) => checks.push({id,status:pass?'pass':'fail',detail});
  const msg = evidence.messages[0], coin = msg?.coins[0];
  check('schema', receipt.version === 1, 'Receipt schema version 1');
  check('chain', receipt.chainId === CHAIN && evidence.chainId === CHAIN, 'Diana testnet');
  check('hash', receipt.txHash.toUpperCase() === evidence.txHash.toUpperCase(), 'Transaction hash matches');
  check('commit', evidence.code === 0 && /^\d+$/.test(evidence.height) && BigInt(evidence.height) > 0n, 'Committed successfully');
  check('messages', evidence.messages.length === 1 && msg?.type === '/cosmos.bank.v1beta1.MsgSend', 'Exactly one bank transfer');
  check('sender', msg?.sender === receipt.sender, 'Sender matches');
  check('recipient', msg?.recipient === receipt.recipient, 'Recipient matches');
  check('amount', msg?.coins.length === 1 && coin?.amount === receipt.amountUqor && /^[1-9]\d*$/.test(receipt.amountUqor), 'Exact amount in native units');
  check('denom', coin?.denom === 'uqor' && receipt.denom === 'uqor', 'Native uqor denomination');
  check('memo', evidence.memo === receipt.memo, 'Exact intent memo');
  if (receipt.blockHeight) check('height', receipt.blockHeight === evidence.height, 'Block height matches');
  const paymentMatches = checks.every(c=>c.status==='pass');
  const committedFailure = evidence.code!==0 && checks.filter(c=>c.id!=='commit').every(c=>c.status==='pass');
  checks.push({id:'hybrid',status:evidence.hybridAtCommit===null?'unknown':evidence.hybridAtCommit?'pass':'fail',detail:'Hybrid layer in the committed transaction, attributed to chain validation'});
  return {paymentMatches,hybridVerifiedAtCommit:evidence.hybridAtCommit,signatureReverified:evidence.signatureReverified,
    currentKeyStatus:evidence.currentKeyStatus,checks,committedFailure};
}
