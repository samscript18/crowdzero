# Local integration setup

Deployment is deferred. The web server and worker are not started by these setup commands.

## Inspect configuration safely

Run `npm run connections`. It prints configured/missing flags without tokens, database URLs or account secrets. `npm run connections -- --live` performs read-only checks of configured services: MongoDB ping, a one-row Centaur read, Telegram getMe and X user identity. It does not publish messages or posts.

## Market prices

The built-in adapter uses Twelve Data's daily time-series endpoint. Obtain a provider account/key and check its current plan coverage and redistribution terms. Free-tier availability does not imply all asset classes or a public commercial licence are included.

As checked on 14 December 2026, the [Basic plan](https://twelvedata.com/pricing) costs $0 and allows 8 API credits per minute and 800 daily credits, with internal non-display usage. Use it for the permitted local testing scope; confirm a suitable licence before showing provider-derived data publicly. The adapter's daily cache and request spacing keep routine usage bounded.

Add `TWELVE_DATA_API_KEY` and an explicit `MARKET_SYMBOL_MAP` to `.env.local`. Map actual Centaur asset IDs from `/api/v1/assets` to reviewed provider symbols and, where appropriate, exchanges and currencies:

```dotenv
# Replace the illustrative ID with the actual Centaur ID.
MARKET_SYMBOL_MAP={"123":{"symbol":"NVDA","exchange":"NASDAQ","currency":"USD"}}
```

Preview with `npm run market-data`. Fetch and persist with `npm run market-data -- --apply`. The adapter bounds the map to 20 assets and spaces requests. Scheduled syncs cache successful provider results per UTC day and mapping, preserve existing history on errors, reject mismatched instruments and discard current-day bars. Exchange history is not substituted for an unrelated asset or ETF.

`PRICE_DATA_URL` remains supported and takes precedence when you have your own licensed HTTPS feed. Add `THEME_DATA_URL` for external sector/category enrichment. Curated fallback classifications remain visibly distinct from unclassified assets. No outside classification or price data is invented.

Provider contract: https://twelvedata.com/docs#time-series

## Current validation result

The local suite passes 27 tests, including real GAME SDK construction/execution and elizaOS type compatibility. TypeScript and the production build pass. Centaur's read-only live check succeeds. Atlas currently fails node connections with `MongoNetworkTimeoutError`; verify that the cluster is running, this machine's current IP is permitted, and the local network can reach Atlas. No URI or TLS security setting was changed. Price-provider, Telegram and X live checks await their credentials. Public webhook registration awaits the HTTPS receiver and is deferred with deployment.

## Telegram and Centaur webhooks

Add `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, and optionally `TELEGRAM_CHANNEL_ID`. Validate bot identity with the read-only connection check.

Registration needs a public HTTPS `APP_URL`; localhost cannot receive provider deliveries. Preview registration using:

```sh
npm run webhooks:register -- --service=telegram
npm run webhooks:register -- --service=centaur
```

Add `--apply` only when the configured public receiver exists. These commands deliberately refuse a localhost URL. Centaur requires webhook-management scope. Newly returned Centaur secrets are saved in an ignored `data/centaur-webhook-secret-<endpoint-id>.env` file with owner-only permissions; copy the value to `.env.local`. The command prints the filename, never the secret. An existing matching endpoint is reused instead of creating duplicates.

Public receiver registration remains deferred with deployment. Telegram send permissions and channel administration still require verification after configuring the actual account.

Telegram update IDs are recorded in MongoDB to suppress webhook redelivery. Alert delivery writes a per-chat `sending` state before the API call; ambiguous network outcomes become `unknown` and are not automatically retried. Bot commands accept `/command@botname` form. After deployment, use the registration preview above, then invoke `--apply` and exercise `/start`, `/follow asset <id>`, `/list`, `/consensus BTC`, `/score <id>`, and `/stop` from Telegram. The operator has separately verified manual channel publishing; webhook-driven personal alerts have not yet been live-verified.

## X

Current X API v2 documentation specifies OAuth 2 access tokens for both `POST /2/tweets` and `POST /2/media/upload`; an OAuth 1.0a signature and the legacy app-only `X_BEARER_TOKEN` cannot authorize these documented v2 write paths. CROWDZERO therefore uses `X_USER_ACCESS_TOKEN` (OAuth 2 user-context token) with `tweet.write` and `media.write` to upload the report card and create the post. The requested OAuth 1.0a app/access key variables are not used or needed for these current v2 endpoints. See the official [create post](https://docs.x.com/x-api/posts/create-post) and [upload media](https://docs.x.com/x-api/media/upload-media) requirements.

`PUBLISH_ALERTS` remains `false` by default. Automated delivery stores a `sending` record before a post request, records successful post IDs, and leaves ambiguous network outcomes as `unknown` to avoid reposting. It uses X's documented `Idempotency-Key` for best-effort duplicate protection and retries one rate-limited response after a bounded wait. To deliberately send one real stored divergence post and its card, run `npm run x:test -- --alert-id=<stored-divergence-id> --confirm-post`. This is an operator action that incurs X API usage and publishes publicly; do not run it without explicit approval. Without the flag, the command only prints usage. Read-only connection checks do not test write scopes.

`PUBLISH_ALERTS` defaults to false. No test suite posts to X or sends Telegram messages. Enable external publication only once the account, intended destinations and data-use permission are confirmed.

## Agents

Both adapters expose consensus, trader reputation, exposure and signal records. `integrations/client.ts` validates IDs, HTTP status and the evidence envelope. Local adapter tests exercise callbacks, response construction and failures without a trading platform or orders.

elizaOS: import `createCrowdZeroPlugin({baseUrl})` in the consuming agent. Its plugin contract is checked against installed elizaOS 2.0.5. Virtuals: import `createVirtualsSdkTools(baseUrl)` from `integrations/virtuals/sdk.ts`. Tests construct a real GAME 0.1.14 worker and execute all four functions with controlled transport. See `integrations/README.md`. Hosted agent/platform verification is separate and requires the corresponding account and model environment.

REST and MCP routes, query schemas, returned evidence fields and production rate limits are listed in [`api.md`](api.md).

## Permission and forward proof

The draft in `docs/centaur-data-permission.md` is ready to send after review. Nothing has been sent, and permission is not assumed. Prospective alerts still need elapsed real time for 1D, 7D and 30D outcomes. Missing forward marks stay pending.
