import {useState} from 'react';
import {api,errorText} from '../api';
import {connectWallet,signLink,initializeWallet,mobileLink} from '../wallet';
import {Address,Notice,Step} from '../components';
export function Link(){
  const [token]=useState(()=>{const fragment=location.hash.slice(1);if(fragment){sessionStorage.setItem('qthanks-link',fragment);history.replaceState(null,'',location.pathname);}return fragment||sessionStorage.getItem('qthanks-link')||'';});
  const [address,setAddress]=useState(''),[challenge,setChallenge]=useState<any>(),[proof,setProof]=useState<unknown>(),[code,setCode]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[needsInit,setNeedsInit]=useState(false),[initialized,setInitialized]=useState(false);
  async function run(task:()=>Promise<void>){setBusy(true);setError('');try{await task();}catch(e){setError(errorText(e));if((e as Error).message==='PQ_INITIALIZATION_REQUIRED')setNeedsInit(true);}finally{setBusy(false);}}
  async function connect(){await run(async()=>{const wallet=await connectWallet();setAddress(wallet.address);setChallenge(await api('/link/challenge',{token,address:wallet.address}));setNeedsInit(false);});}
  async function submit(oldSignature?:unknown){const signature=proof??await signLink(challenge.message,address);setProof(signature);if(challenge.oldMessage&&!oldSignature)return;const result=await api('/link/proof',{token,signature,oldSignature});setCode(result.comparisonCode);sessionStorage.removeItem('qthanks-link');}
  return <div className="two-column"><section className="panel flow-panel"><p className="eyebrow">CONNECT YOUR IDENTITY</p><h1>{code?'Confirm in Telegram':'One person. Your wallet.'}</h1><p className="lead">Prove wallet ownership, then confirm from your private Telegram chat.</p>
    {!token?<Notice tone="warning">Open your bot’s private chat and send /link to get a personal link.</Notice>:<>
      {address&&<Address label="Selected wallet" value={address}/>}
      {error&&<Notice tone="warning">{error}</Notice>}
      {code?<><p className="eyebrow">YOUR COMPARISON CODE</p><div className="comparison-code">{code}</div><Notice>Return to Telegram. Check the wallet address and this code before pressing Confirm. The binding is inactive until you confirm there.</Notice></>:<>
        {!challenge&&<button disabled={busy} onClick={connect}>{busy?'Connecting…':address?'Check registered key again':'Connect QoreX'}</button>}
        {needsInit&&<div className="init-box"><p>A wallet-approved self-transfer of 0.000001 test QOR, plus the displayed fee, can initialize the key. Get test funds first.</p><button className="secondary" disabled={busy||initialized} onClick={()=>run(async()=>{setInitialized(true);const result=await initializeWallet(address);setError('Initialization submitted: '+result.txHash+'. Check the registered key once it confirms.');})}>Initialize with a self-transfer</button>{initialized&&<p>Check QoreX history before attempting another transaction.</p>}</div>}
        {challenge&&!proof&&<><details><summary>Read the exact linking statement</summary><pre>{challenge.message}</pre></details><button disabled={busy} onClick={()=>run(()=>submit())}>{busy?'Waiting for QoreX…':'Sign linking proof'}</button></>}
        {challenge?.oldMessage&&!!proof&&<><Notice>Switch QoreX to your previous wallet to authorize this replacement.</Notice><Address label="Previous wallet" value={challenge.oldAddress}/><button disabled={busy} onClick={()=>run(async()=>submit(await signLink(challenge.oldMessage,challenge.oldAddress)))}>Authorize with previous wallet</button></>}
      </>}
    </>}
    {location.protocol==='https:'&&token&&!code&&<a className="text-link" href={mobileLink(location.origin+'/link#'+token)}>Open in QoreX mobile ↗</a>}
  </section><aside className="panel subtle"><p className="eyebrow">TWO CHECKS, ONE LINK</p><Step number="01" title="QoreX proves ownership">Your wallet signs a readable statement. It does not send a tip.</Step><Step number="02" title="Telegram confirms you">Only the person who requested this link can activate it.</Step><Step number="03" title="You keep control">Every future tip needs its own wallet approval. Keys stay in QoreX.</Step><div className="aside-note">Diana is QoreChain’s test network. This build uses test QOR only.</div></aside></div>;
}
