import {useEffect,useState} from 'react';
import {api} from './api';
import {Link} from './pages/Link';
import {Tip} from './pages/Tip';
import {Proof} from './pages/Proof';
import {Step} from './components';
import './style.css';
function Mark(){return <span className="brand-mark" aria-hidden="true">s<span>↗</span></span>;}
export function App(){
  const [health,setHealth]=useState<{botConfigured:boolean;botName:string|null}>();
  useEffect(()=>{api('/health').then(setHealth).catch(()=>{});},[]);
  const path=location.pathname,tip=/^\/tip\/([a-zA-Z0-9]+)$/.exec(path),proof=/^\/proof(?:\/([a-fA-F0-9]{64}))?\/?$/.exec(path);
  const botUrl=health?.botConfigured&&health.botName?`https://t.me/${health.botName}`:null;
  return <div className="app-shell"><header><a href="/" className="brand" aria-label="Send It home"><Mark/><span>Send It</span></a><nav aria-label="Main navigation"><a href="/" className={path==='/'?'active':''}>Overview</a><a href="/proof" className={proof?'active':''}>Verify a payment</a></nav><span className="network"><span/>Diana testnet</span></header>
    <main>{path==='/link'?<Link/>:tip?<Tip id={tip[1]}/>:proof?<Proof initialHash={proof[1]}/>:path==='/'?<>
      <div className="hero"><div className="hero-copy"><p className="eyebrow">FOR THE PEOPLE WHO HELP</p><h1>A little thanks.<br/>A verifiable payment.</h1><p className="hero-description">Turn a helpful Telegram reply into a thank-you. Approve a test QOR tip in your own wallet, then check exactly what reached theirs.</p><div className="hero-actions">{botUrl?<a className="button" href={botUrl} target="_blank" rel="noreferrer">Open Telegram bot ↗</a>:<a className="button" href="#get-started">Get started ↓</a>}<a className="text-link" href="/proof">Inspect a payment ↗</a></div><div className="principles"><span>Wallet-approved</span><span>No custody</span><span>Publicly verifiable</span></div></div>
      <div className="example-flow" aria-label="Illustrated example, not a live payment"><div className="example-label"><span className="tiny-square"/> HOW IT WORKS · ILLUSTRATION</div><div className="message"><div className="avatar">A</div><div><strong>A helpful reply</strong><p>That fixed it. Thanks for explaining!</p></div></div><div className="reply-command"><span className="reply-line"/><div><small>Reply to their message</small><code>/tip 1</code></div><span className="send-arrow">↗</span></div><div className="flow-connector">↓</div><div className="example-receipt"><div><span className="eyebrow">YOUR WALLET APPROVAL</span><strong>1 <span>test QOR</span></strong></div><div className="receipt-lines"><span>Review recipient</span><span>Approve in QoreX</span><span>Verify on Diana</span></div><div className="receipt-foot"><span>secp256k1 + ML-DSA-87</span><span>↗</span></div></div></div></div>
      <section className="workflow" id="get-started"><div className="section-heading"><p className="eyebrow">FROM HELPFUL TO THANKED</p><h2>Three steps. You stay in control.</h2></div><div className="steps"><Step number="01" title="Link your wallet">Open the bot privately and send /link. Sign in QoreX, then confirm the matching code in Telegram.</Step><Step number="02" title="Reply with a tip">Reply /tip 1 to a linked person’s message. Review the destination and fee before approving.</Step><Step number="03" title="Check the proof">Confirmation comes from chain evidence. Anyone can inspect the receipt without connecting a wallet.</Step></div></section>
      <section className="evidence-banner"><div className="proof-seal">✓</div><div><p className="eyebrow">EVIDENCE YOU CAN INSPECT</p><h2>A hash is a starting point.</h2><p>Check the transfer details, hybrid signature layer and current-key verification separately.</p></div><a className="button secondary" href="/proof">Open verifier ↗</a></section>
      <div className="setup-note"><strong>{botUrl?'Testnet demonstration':'Local build · bot setup pending'}</strong><p>{botUrl?'Use test QOR only. Real-wallet validation and live evidence are tracked in the project’s evidence register.':'Add your existing bot configuration locally, then deploy with HTTPS before connecting its webhook. No live payment evidence has been recorded yet.'}</p></div>
    </>:<section className="panel"><h1>Page not found</h1><a href="/">Return to Send It</a></section>}</main>
    <footer><a href="/" className="brand"><Mark/><span>Send It</span></a><p>Test tokens. Real checks.<br/><span>Built for QoreChain · Keys stay in QoreX.</span></p><a href="https://docs.qorechain.io/qorex/dapp-integration/" target="_blank" rel="noreferrer">QoreX documentation ↗</a></footer>
  </div>;
}
