# Operations

## Configuration

Use Node 24+, one service process and persistent local disk. Set `APP_ORIGIN` to the external HTTPS origin, `PORT`, `HOST` if needed, `DATABASE_PATH`, bot username/token, `TELEGRAM_WEBHOOK_SECRET` and `ERASURE_KEY`. Generate secrets using `npm run setup` or a secure random generator. The erasure key must remain stable across restart and restore. Losing it loses the ability to match retained authorization tombstones.

The service does not register a webhook automatically. Replacing an existing bot's webhook diverts its updates from the old application. Before switching, save its current configuration, verify the new host's `/api/health`, and agree the cutover. Use Telegram's `setWebhook` with the HTTPS URL ending `/api/telegram`, `secret_token` matching the configured secret, and allowed updates `message` and `callback_query`. Do not drop pending updates during cutover. Inspect `getWebhookInfo` afterward. Never place token-bearing URLs into logs or screenshots.

BotFather group privacy mode may prevent delivery of `/tip 1` without a mention. `/tip@YourBotName 1` targets the bot explicitly. Test both with the intended group configuration. This is an ordinary bot: do not configure Mini App or WebApp buttons.

## Deployment

The included Dockerfile packages the Node service and static UI. Mount `/app/data` to persistent storage; inject environment secrets at runtime. Set `HOST=0.0.0.0` inside a container and terminate HTTPS at the reverse proxy. Deploy one replica; scaling requires a shared transactional store and coordinated worker/outbox leases.

Exclude `.env.local`, data, database backups, capabilities and Telegram IDs from public artifacts. Restrict host/database access. A reverse proxy should enforce request/rate limits without logging payloads or authorization headers. The application's per-address rate limit uses the direct socket address, so a proxy may share that limit across its users; configure proxy limits before increasing the application budget.

## Backup and recovery

Use SQLite's online backup tooling, or stop the service before copying the database and any WAL files together. Back up the erasure key separately under restricted access. Restore the database and same erasure key before restarting. Test restores on a copy.

SIGNING becomes UNKNOWN after two minutes. SUBMITTED hashes are read from chain after restart. Never change UNKNOWN back to CREATED or rebroadcast automatically. The sender can unlock the checkout again and paste the QoreX-history hash. Unlinking cannot cancel a signed native payment. Notification retries are independent of payment state and may deliver twice after an ambiguous network failure.

Inspect redacted operational errors and `/api/health`; never log whole Telegram updates or signature payloads. Stop the old bot worker before switching. Test faucet, endpoints, QoreX capabilities and registered-key proof against actual Diana wallets before advertising this build as live.

Authenticated checkout polling uses a validated per-session budget separate from the anonymous socket budget. A corrected transaction hash replaces an existing one only after exact payment verification; unavailable replacements preserve the original evidence. A matching settled payment with missing hybrid proof retains its hash and displays a warning rather than offering another payment.
