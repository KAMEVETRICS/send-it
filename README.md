# Send It

Tip the person behind a helpful Telegram reply, then verify the payment.

![Send It cover](assets/submission/send-it-cover.png)

[Website](https://thanks.sendstock.website) · [Telegram bot](https://t.me/Sendstockbot)

**Status: deployed at https://thanks.sendstock.website as Send It.** Telegram's display name is Send It, with username @Sendstockbot. The replacement token is deployed, the old token is rejected, and the HTTPS webhook remained configured on a later AWS-side check with no queued updates or delivery errors. Real-user Telegram and wallet acceptance remain open. No real transaction fixture is included yet. Browser tests use injected wallet doubles. This project uses Diana testnet and test QOR only.

## Run locally

Requires Node.js 24 or later and npm. From this directory:

```sh
npm ci
npm run setup
npm run build
npm run dev
```

Open http://localhost:3000. `setup` preserves an existing `.env.local`; otherwise it generates webhook and erasure secrets. Keep that file private. For frontend development use `npm run dev:web` in another terminal; API requests proxy to port 3000.

## Reuse your existing Telegram bot

Add `TELEGRAM_BOT_NAME` (without `@`) and `TELEGRAM_BOT_TOKEN` to `.env.local`. Do not paste the token into chat, commit it, or put it in a frontend variable. Adding the token does not change the bot's webhook. Before connecting an old bot, review its current webhook and deploy this service with HTTPS and durable SQLite. See [operations](docs/OPERATIONS.md).

Two consenting testers need QoreX wallets switched to **Diana**, QoreChain's test network. Obtain test funds using the official QoreX testnet/faucet flow. New wallets may need a wallet-approved first transaction to register their post-quantum key. Never use a recovery phrase in this application.

In each tester's private bot chat, send `/start`, then `/link`. Sign the readable statement in QoreX and confirm the matching wallet address and comparison code in Telegram. In a group with the bot, reply `/tip 1` to the other tester's normal message. Review privately, approve in QoreX, and wait for chain verification. The bot never signs or holds funds.

## Included

- Wallet linking with registered hybrid signature verification and private Telegram confirmation.
- Frozen recipient addresses and binding versions; exact decimal amounts; rate limits.
- Atomic signing reservation, persisted transaction hashes, restart recovery and manual reconciliation.
- Webhook secret checking and delivery deduplication; durable notification outbox.
- Wallet-free receipt lookup, JSON export and standalone verifier.
- `/unlink`, `/forget`, `/erase`, privacy disclosure and retained authorization protections.

```sh
npm test
npm run typecheck
npm run build
npm run test:e2e
npm run verify:receipt -- receipt.json
npm run verify:receipt -- receipt.json --secondary
```

Browser tests use installed Chrome and localhost port 5176. The CLI queries public chain nodes directly, independently of this service. Exit 0 means matching committed hybrid payment evidence, 1 means mismatch, 2 means unavailable. Independent signature re-verification is reported separately. Both node presets share a QoreChain operator.

## Boundaries and unfinished acceptance

No mainnet, custody, automatic retry, escrow, Telegram Mini App, or public social ranking. A native transfer can deliberately be signed twice with the same memo; database uniqueness cannot prevent that on-chain. Any uncertain wallet result requires checking history; the build conservatively keeps even wallet refusals in recovery instead of offering another prompt.

Live linking, two-user tipping, primary/secondary proof reproduction and mobile QoreX testing are still required. Proof Room, public recognition and localized UI are deferred until the core live gate passes. The submission video remains to be recorded. See [evidence register](evidence/README.md), [threat model](docs/THREAT-MODEL.md), and [demo checklist](docs/DEMO.md).

## Provenance

Scaffolded with `create-qorechain-dapp@0.14.0` (`fullstack-web`, testnet), then adapted into this app. QoreSign 0.2.0 verifies hybrid proofs; QoreChain SDK 0.14.0 and QoreX types 0.1.0 are included. Transfer messages use cosmjs-types; React/Vite provide the UI, Hono the service, grammY Telegram delivery and Node SQLite persistence. Dependency licenses remain their own. [AI assistance](AI_USAGE.md).
