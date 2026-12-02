import {useEffect,useState} from 'react';
import {api,errorText} from '../api';
import {connectWallet,sendTip,signLink} from '../wallet';
import {Address,Notice} from '../components';
import {formatQor} from '../../../../packages/core/src/amount';
import type {TipIntent} from '../../../../packages/core/src/types';
type CheckoutIntent=TipIntent&{recipientLabel?:string;mappingChanged?:boolean;paymentWarning?:string};
export function Tip({id}:{id:string}){
  const [token,setToken]=useState(sessionStorage.getItem('qthanks-tip:'+id)??''),[intent,setIntent]=useState<CheckoutIntent>(),[busy,setBusy]=useState(false),[error,setError]=useState(''),[hash,setHash]=useState('');
  useEffect(()=>{if(!token)return;let active=true;async function refresh(){try{const result=await api<TipIntent>('/tips/'+id,undefined,token);if(active)setIntent(result);}catch(e){if(active)setError(errorText(e));}}void refresh();const timer=setInterval(refresh,3000);return()=>{active=false;clearInterval(timer);};},[id,token]);
  async function unlock(){setBusy(true);setError('');try{const c=await api('/tips/'+id+'/challenge',{});const connected=await connectWallet();if(connected.address!==c.sender)throw new Error('WALLET_CHANGED');const signature=await signLink(c.message,c.sender);const result=await api('/tips/'+id+'/authorize',{nonce:c.nonce,signature});setToken(result.token);setIntent(result.intent);sessionStorage.setItem('qthanks-tip:'+id,result.token);}catch(e){setError(errorText(e));}finally{setBusy(false);}}
  async function approve(){setBusy(true);setError('');try{const frozen=await api<TipIntent>('/tips/'+id+'/reserve',{},token);setIntent({...frozen,state:'SIGNING'});const result=await sendTip(frozen);setHash(result.txHash);await api('/tips/'+id+'/hash',{hash:result.txHash},token);setIntent({...frozen,state:'SUBMITTED',txHash:result.txHash});}catch(e){setError(errorText(e));setIntent(i=>i?{...i,state:'UNKNOWN'}:i);try{await api('/tips/'+id+'/unknown',{},token);}catch{/* The server also expires abandoned signing reservations. */}}finally{setBusy(false);}}
  async function reconcile(){setBusy(true);setError('');try{await api('/tips/'+id+'/hash',{hash:hash.trim()},token);setIntent(i=>i?{...i,state:'SUBMITTED',txHash:hash.trim()}:i);}catch(e){setError(errorText(e));}finally{setBusy(false);}}
  const state=intent?.state,unknown=state==='UNKNOWN'||state==='SIGNING',closed=state&&['FAILED','EXPIRED','INVALIDATED'].includes(state);
  return <div className="checkout"><section className="panel flow-panel"><p className="eyebrow">A THANK-YOU, WITH YOUR APPROVAL</p><h1>{state==='CONFIRMED'?'Your thanks is confirmed.':unknown?'Check your wallet history':state==='SUBMITTED'?'Checking the payment…':'Review your tip'}</h1>
    {error&&<Notice tone="warning">{error}</Notice>}
    {!intent?<><p className="lead">Unlock this private review with the wallet that created the tip. Signing this statement does not send funds.</p><button disabled={busy} onClick={unlock}>{busy?'Waiting for QoreX…':'Unlock with QoreX'}</button></>:<>
      {intent.recipientLabel&&<p>Thanking <strong>{intent.recipientLabel}</strong> (label from the replied-to message)</p>}
      {intent.mappingChanged&&<Notice tone="warning">A wallet mapping changed. This review retains the original destination. Any already signed transfer can still settle there.</Notice>}
      {intent.paymentWarning&&<Notice tone="warning">{intent.paymentWarning}</Notice>}
      <div className="amount-display">{formatQor(intent.amountUqor)} <span>test QOR</span></div><Address label="From your wallet" value={intent.sender}/><Address label="Frozen recipient wallet" value={intent.recipient}/>
      <div className="detail-row"><span>Network</span><strong>Diana testnet</strong></div><div className="detail-row"><span>Network fee</span><strong>Shown in QoreX</strong></div><div className="detail-row"><span>Status</span><strong>{state}</strong></div>
      {state==='CREATED'&&<><Notice>Check the complete destination address. The bot maps Telegram identities to wallets; your wallet approves the transfer.</Notice><button disabled={busy} onClick={approve}>{busy?'Opening QoreX…':`Approve ${formatQor(intent.amountUqor)} test QOR`}</button></>}
      {(unknown||state==='SUBMITTED')&&<><Notice tone="warning">A transfer may already have been signed or sent. Do not send another tip to replace it. Find the transaction hash in QoreX history and reconcile it below. A replacement hash must match this exact payment before it replaces the saved hash.</Notice><label htmlFor="reconcile-hash">Transaction hash from QoreX</label><input id="reconcile-hash" value={hash} onChange={e=>setHash(e.target.value)} spellCheck={false} autoComplete="off" placeholder="64-character transaction hash"/><button className="secondary" disabled={busy||!/^[a-fA-F0-9]{64}$/.test(hash.trim())} onClick={reconcile}>Check this transaction</button></>}
      {state==='SUBMITTED'&&<Notice>The service is checking committed chain evidence. A returned hash alone is not confirmation. It is safe to close this page.</Notice>}
      {state==='CONFIRMED'&&<><Notice tone="success">The exact payment and committed hybrid signature layer were checked against Diana.</Notice><a className="button" href={'/proof/'+intent.txHash}>Inspect payment proof ↗</a></>}
      {closed&&<Notice tone="warning">This request is {state.toLowerCase()}. Check wallet history before starting another tip in Telegram.</Notice>}
      {intent.txHash&&<Address label="Transaction hash" value={intent.txHash}/>}<details><summary>Exact intent memo</summary><code>{intent.memo}</code></details>
    </>}
  </section><p className="quiet">No funds are held by Send It. Signing and broadcasting happen inside QoreX.</p></div>;
}
