import { describe,it,expect } from 'vitest';
import { connectWallet, sendTip, signLink } from '../apps/web/src/wallet';
import { CHAIN } from '../packages/core/src/types';
describe('QoreX boundary',()=>{
  it('rejects missing or unsupported providers',async()=>{
    await expect(connectWallet(undefined)).rejects.toThrow('QOREX_REQUIRED');
    await expect(connectWallet({} as any)).rejects.toThrow();
  });
  it('rejects present-but-refusing methods when capabilities do not advertise hybrid signing',async()=>{
    const provider={capabilities:['signAndBroadcast'],enable:async()=>{},getKey:async()=>({bech32Address:'qor1test'}),signArbitrary:async()=>{throw new Error('unsupported');},signAndBroadcast:async()=>({})};
    await expect(connectWallet(provider as any)).rejects.toThrow('QOREX_UPDATE_REQUIRED');
  });
  it('propagates wrong network and never falls back to another chain',async()=>{
    const provider={enable:async(chain:string)=>{expect(chain).toBe(CHAIN);throw new Error('wrong network');},getKey:async()=>({bech32Address:'qor1sender'}),signArbitrary:async()=>({}),signAndBroadcast:async()=>({})};
    await expect(connectWallet(provider as any)).rejects.toThrow('wrong network');
  });
  it('stops an account switch before broadcasting',async()=>{
    let called=false;
    const provider={enable:async()=>{},getKey:async()=>({bech32Address:'qor1other'}),signArbitrary:async()=>({}),signAndBroadcast:async()=>{called=true;return {};}};
    await expect(sendTip({sender:'qor1sender',chainId:CHAIN} as any,provider as any)).rejects.toThrow('WALLET_CHANGED');expect(called).toBe(false);
  });
  it('passes readable challenge text and expected signer to wallet',async()=>{
    const provider={enable:async()=>{},getKey:async()=>({bech32Address:'qor1sender'}),signAndBroadcast:async()=>({}),signArbitrary:async(chain:string,address:string,message:string)=>{expect([chain,address,message]).toEqual([CHAIN,'qor1sender','challenge']);return {signed:true};}};
    expect(await signLink('challenge','qor1sender',provider as any)).toEqual({signed:true});
  });
});
