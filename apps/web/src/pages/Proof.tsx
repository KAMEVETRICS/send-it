import {useEffect,useState} from 'react';
import {api,errorText} from '../api';
import {Address,Notice} from '../components';
import {formatQor} from '../../../../packages/core/src/amount';
import type {ProofReport,ReceiptV1} from '../../../../packages/core/src/types';
export function Proof({initialHash=''}:{initialHash?:string}){
  const [hash,setHash]=useState(initialHash),[receipt,setReceipt]=useState<ReceiptV1>(),[report,setReport]=useState<ProofReport>(),[busy,setBusy]=useState(false),[error,setError]=useState(''),[assertion,setAssertion]=useState('');
  async function lookup(value=hash){setBusy(true);setError('');setReport(undefined);setReceipt(undefined);try{const r=await api('/proof/'+encodeURIComponent(value.trim()));setReceipt(r.receipt);setReport(r.report);}catch(e){setError(errorText(e));}finally{setBusy(false);}}
  useEffect(()=>{if(initialHash)void lookup(initialHash);},[]);
  async function verify(){setBusy(true);setError('');try{const claim=JSON.parse(assertion);const result=await api<ProofReport>('/verify',claim);setReceipt(claim);setReport(result);}catch(e){setError(errorText(e));}finally{setBusy(false);}}
  function download(){if(!receipt)return;const blob=new Blob([JSON.stringify(receipt,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`send-it-${receipt.txHash}.json`;a.click();URL.revokeObjectURL(url);}
  const confirmed=report?.paymentMatches&&report.hybridVerifiedAtCommit;
  return <div className="two-column"><section className="panel flow-panel"><p className="eyebrow">PUBLIC PAYMENT VERIFIER</p><h1>Check the evidence.</h1><p className="lead">No wallet needed.</p><p>Look up a transfer or verify the claims in an exported receipt directly against Diana.</p>
    <form onSubmit={e=>{e.preventDefault();void lookup();}}><label htmlFor="hash">Transaction hash</label><div className="input-action"><input id="hash" value={hash} onChange={e=>setHash(e.target.value)} spellCheck={false} autoComplete="off" placeholder="Paste a 64-character hash"/><button disabled={busy||!/^[a-fA-F0-9]{64}$/.test(hash.trim())}>{busy?'Checking…':'Verify'}</button></div></form>
    {error&&<Notice tone="warning">{error}</Notice>}
    {report&&<div className="proof-report"><div className={'proof-heading '+(confirmed?'passed':'pending')}><span className="proof-seal">{confirmed?'✓':'?'}</span><div><p className="eyebrow">CHAIN EVIDENCE</p><h2>{confirmed?'Payment verified':report.paymentMatches===false?'Receipt does not match':'Verification incomplete'}</h2></div></div>
      {receipt&&<><div className="amount-display small">{/^[1-9]\d*$/.test(receipt.amountUqor)?formatQor(receipt.amountUqor):'Invalid amount'} <span>test QOR</span></div><Address label="Sender" value={receipt.sender}/><Address label="Recipient" value={receipt.recipient}/></>}
      <ul className="checks">{report.checks.map(c=><li key={c.id}><span className={'check '+c.status}>{c.status==='pass'?'✓':c.status==='fail'?'×':'?'}</span><span>{c.detail}</span><small>{c.status}</small></li>)}</ul>
      <Notice>Independent signature re-verification: {report.signatureReverified===true?'passed':'unavailable'}. {report.currentKeyStatus}. Chain confirmation and current-key checks are separate.</Notice>
      {receipt&&<button className="secondary" onClick={download}>Download receipt JSON ↓</button>}
    </div>}
    <details className="receipt-import"><summary>Verify an exported receipt</summary><label htmlFor="receipt">Receipt JSON</label><textarea id="receipt" rows={8} value={assertion} onChange={e=>setAssertion(e.target.value)} spellCheck={false}/><button disabled={busy||!assertion} onClick={verify}>Check receipt claims</button></details>
  </section><aside className="panel subtle"><p className="eyebrow">WHAT A PROOF TELLS YOU</p><h2>Trust the checks.</h2><p>We compare the committed transaction to the receipt: sender, recipient, amount, denomination, memo and message count.</p><hr/><h3>Three different questions</h3><p><strong>Did the payment match?</strong><br/>Exact transfer details, checked against chain data.</p><p><strong>Did it carry a hybrid layer?</strong><br/>Attributed to the chain’s validation at commitment.</p><p><strong>Can its signature be verified now?</strong><br/>A separate check. Key rotation can make historical re-verification unavailable.</p><div className="aside-note">Public proofs contain wallet addresses, not Telegram handles. A receipt does not prove someone’s social identity.</div></aside></div>;
}
