import { MsgSend } from 'cosmjs-types/cosmos/bank/v1beta1/tx';
import { CHAIN, requireThat, type TipIntent } from '../../../packages/core/src/types';
export interface NativeProvider {
  capabilities?:string[];
  enable(chain: string): Promise<void>;
  getKey(chain: string): Promise<{bech32Address: string}>;
  signArbitrary(chain: string,address: string,message: string): Promise<unknown>;
  signAndBroadcast(args: {chainId: string;messages: {typeUrl:string;value:Uint8Array}[];memo:string;gasLimit?:number}): Promise<{txHash:string;code?:number;shield?:string}>;
}
function injected(): NativeProvider | undefined { return typeof window==='undefined'?undefined:(window as unknown as {qorex?:{native?:NativeProvider}}).qorex?.native; }
function required(provider = injected()): NativeProvider {
  requireThat(provider && typeof provider.enable==='function' && typeof provider.getKey==='function' && typeof provider.signArbitrary==='function' && typeof provider.signAndBroadcast==='function','QOREX_REQUIRED');
  if(provider.capabilities!==undefined)requireThat(provider.capabilities.includes('signArbitrary')&&provider.capabilities.includes('signAndBroadcast'),'QOREX_UPDATE_REQUIRED');return provider;
}
export async function connectWallet(provider?:NativeProvider):Promise<{address:string}> {
  const p=required(provider);await p.enable(CHAIN);return {address:(await p.getKey(CHAIN)).bech32Address};
}
export async function signLink(message:string,address:string,provider?:NativeProvider):Promise<unknown> {
  const p=required(provider);const connected=await connectWallet(p);requireThat(connected.address===address,'WALLET_CHANGED');
  return p.signArbitrary(CHAIN,address,message);
}
export async function sendTip(intent:TipIntent,provider?:NativeProvider):Promise<{txHash:string;code?:number;shield?:string}> {
  requireThat(intent.chainId===CHAIN,'WRONG_CHAIN');const p=required(provider);
  const connected=await connectWallet(p);requireThat(connected.address===intent.sender,'WALLET_CHANGED');
  return p.signAndBroadcast({chainId:CHAIN,messages:[{typeUrl:'/cosmos.bank.v1beta1.MsgSend',value:MsgSend.encode({fromAddress:intent.sender,toAddress:intent.recipient,amount:[{denom:'uqor',amount:intent.amountUqor}]}).finish()}],memo:intent.memo,gasLimit:400000});
}
export async function initializeWallet(address:string) {
  return sendTip({chainId:CHAIN,sender:address,recipient:address,amountUqor:'1',memo:'qthanks:initialize'} as TipIntent);
}
export function mobileLink(url:string) {return `qorex://browse?url=${encodeURIComponent(url)}`;}
