import {it,expect} from 'vitest';
import {receiptExitCode} from '../packages/core/src/verify';
it('CLI exits successfully only for matching committed hybrid payment evidence',()=>{
  const report={paymentMatches:true,hybridVerifiedAtCommit:true,signatureReverified:null,currentKeyStatus:'unavailable',checks:[]};
  expect(receiptExitCode(report)).toBe(0);expect(receiptExitCode({...report,paymentMatches:false})).toBe(1);
  expect(receiptExitCode({...report,paymentMatches:null})).toBe(2);expect(receiptExitCode({...report,hybridVerifiedAtCommit:false})).toBe(1);
});
