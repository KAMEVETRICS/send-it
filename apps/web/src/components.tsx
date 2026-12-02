import type {ReactNode} from 'react';
export function Notice({children,tone='info'}:{children:ReactNode;tone?:'info'|'warning'|'success'}){return <div className={'notice '+tone} role={tone==='warning'?'alert':'status'}>{children}</div>;}
export function Address({label,value}:{label:string;value:string}){return <div className="address"><span>{label}</span><code>{value}</code></div>;}
export function Step({number,title,children}:{number:string;title:string;children:ReactNode}){return <div className="step"><span className="step-number">{number}</span><div><h3>{title}</h3><p>{children}</p></div></div>;}
