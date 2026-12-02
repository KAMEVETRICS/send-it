import {CHAIN,type ReceiptV1} from '../packages/core/src/types';
import type {TxEvidence} from '../packages/core/src/verify';
// Synthetic local assertions: this is not a recorded Diana transaction.
export const receipt:ReceiptV1={version:1,chainId:CHAIN,txHash:'A'.repeat(64),sender:'qor1sender',recipient:'qor1recipient',amountUqor:'1000000',denom:'uqor',memo:'qthanks:v1:test'};
export const evidence:TxEvidence={chainId:CHAIN,txHash:receipt.txHash,height:'12',code:0,memo:receipt.memo,messages:[{type:'/cosmos.bank.v1beta1.MsgSend',sender:receipt.sender,recipient:receipt.recipient,coins:[{amount:receipt.amountUqor,denom:'uqor'}]}],hybridAtCommit:true,signatureReverified:null,currentKeyStatus:'registered'};
