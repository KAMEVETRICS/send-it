# Evidence register

No live transaction has been recorded yet. Tests with generated values and injected chain readers are local tests, not live Diana evidence.

## Installed integration contract

- Official scaffold: `create-qorechain-dapp@0.14.0`, `fullstack-web`, `--network testnet`.
- `@qorechain/qoresign@0.2.0`: `verifyMessageWithChain({rest,chainId,signer,data,signature,requirePq:true})` uses the chain-registered key. Require its `possessionProven === true` result as well.
- `fetchPqKeyStatus` exposes `registered`, `publicKey`, `keyType`, and `possessionProven`.
- `inspectTransaction({rest,rpc,chainId,txhash})` decodes committed bytes using RPC. Its `chainId` field is copied from the caller, so the application must verify the RPC network independently.
- `pqLayer.verified` checks the CURRENT registered key and protocol version, not a historical key. A false value may result from rotation. Independent historical re-verification is unavailable unless the historical key and protocol version can be established. We do not turn current-key failure into historical-payment failure.
- A successful committed native transaction with one ML-DSA layer and algorithm 1 is attributed to the chain's validation. This is not independent consensus verification.
- QoreX `native.enable`, `getKey`, `signArbitrary`, `signAndBroadcast` are used. The wallet must itself be switched to Diana. No page-held private keys.
- Advertised capability arrays must include both signing operations. Method-only fallback is used for the documented app 1.2.0 case with no capability declaration; current recommended builds are extension 0.4.0+ or app 1.2.1+. Native `qorex://browse` handoff keeps private capabilities out of third-party HTTP redirect queries.

References: [QoreX integration](https://docs.qorechain.io/qorex/dapp-integration/), installed QoreSign declarations and implementation in `node_modules/@qorechain/qoresign/dist/network.{d.ts,js}`.

## Outstanding live gates

- Registered-key message proof from an explicitly selected throwaway wallet.
- Two separate Telegram users link and complete a test tip.
- Save sanitized ReceiptV1 and primary/secondary verification outputs.
- Mobile QoreX handoff and wallet rejection/reconnect behavior.
- Record actual browser and bot versions, test timestamp, public transaction hash, and observed result.

Never store tokens, mnemonic phrases, private keys, raw Telegram IDs, capabilities, or full message signatures here.
