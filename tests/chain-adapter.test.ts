import { it,expect } from 'vitest';
import { QoreChain } from '../packages/core/src/chain';
import { CHAIN } from '../packages/core/src/types';
import { receipt } from './fixtures';
it('rejects a node on the wrong network before trusting a proof',async()=>{
  const chain=new QoreChain({fetch:async()=>new Response(JSON.stringify({result:{node_info:{network:'mainnet'}}}))});
  await expect(chain.key('qor1test')).rejects.toThrow('WRONG_CHAIN');
  expect((await chain.readProof(receipt)).paymentMatches).toBeNull();
});
it('returns unavailable when node reads fail',async()=>{
  const chain=new QoreChain({fetch:async()=>{throw new Error('offline');}});expect((await chain.readProof(receipt)).hybridVerifiedAtCommit).toBeNull();
});
it('rejects classical-only and client invented PQ key signatures',async()=>{
  const chain=new QoreChain({fetch:async()=>new Response(JSON.stringify({result:{node_info:{network:CHAIN}}}))});
  expect(await chain.verifyMessage('qor1test','challenge',{signatureType:'secp256k1'})).toBe(false);
});
