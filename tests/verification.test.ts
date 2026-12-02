import { describe, it, expect } from 'vitest';
import { verifyEvidence, type TxEvidence } from '../packages/core/src/verify';
import { CHAIN, type ReceiptV1 } from '../packages/core/src/types';
import {receipt,evidence} from './fixtures';
describe('receipt evidence', () => {
  it('requires committed exact payment and hybrid evidence independently', () => {
    const report = verifyEvidence(receipt, evidence);
    expect(report.paymentMatches).toBe(true); expect(report.hybridVerifiedAtCommit).toBe(true);
    expect(report.signatureReverified).toBeNull();
  });
  it.each(['sender','recipient','amountUqor','denom','memo','chainId','txHash'] as const)('rejects altered %s', field => {
    expect(verifyEvidence({ ...receipt, [field]: 'tampered' } as ReceiptV1, evidence).paymentMatches).toBe(false);
  });
  it('rejects extra messages and committed failures', () => {
    expect(verifyEvidence(receipt,{...evidence,messages:[...evidence.messages,...evidence.messages]}).paymentMatches).toBe(false);
    expect(verifyEvidence(receipt,{...evidence,code:5}).committedFailure).toBe(true);
  });
  it('does not infer hybrid signatures from current registration or chain success', () => {
    expect(verifyEvidence(receipt,{...evidence,hybridAtCommit:null}).hybridVerifiedAtCommit).toBeNull();
  });
  it('keeps historical payment valid after key rotation', () => {
    expect(verifyEvidence(receipt,{...evidence,currentKeyStatus:'rotated / unavailable'}).paymentMatches).toBe(true);
  });
  it('reports unavailable evidence honestly', () => expect(verifyEvidence(receipt,null).paymentMatches).toBeNull());
  it('does not treat an unrelated failed transaction as failure of this payment',()=>{
    expect(verifyEvidence(receipt,{...evidence,code:5,memo:'unrelated'}).committedFailure).toBe(false);
  });
});
