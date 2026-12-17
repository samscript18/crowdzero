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

Both optional feeds use Centaur asset IDs. `THEME_DATA_URL` returns a JSON array of objects such as `{"assetId":1,"theme":"Bitcoin ecosystem"}`. `PRICE_DATA_URL` returns daily closes in a JSON array, such as `{"assetId":1,"date":"2026-12-01","close":90000}`. Supply at least 91 days per asset for the default correlation window. CROWDZERO aligns return intervals and requires at least 30 shared observations.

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

Connect the platform account from **Admin → Publishing → Connect CROWDZERO X account**. Configure `X_PUBLISH_CLIENT_ID`, `X_PUBLISH_CLIENT_SECRET` and `X_PUBLISH_ACCOUNT_USERNAME=crowd_zero` separately from the login client. Register `<BETTER_AUTH_URL>/api/administration/x-publishing/callback` as an exact OAuth 2.0 callback in X. Locally this is `http://localhost:3000/api/administration/x-publishing/callback`. The connection requests read, write, media and offline permissions and verifies the returned username before accepting credentials. A personal account is rejected.

The backend stores encrypted access/refresh tokens in `platformIntegrations`, bound to the stable `BETTER_AUTH_SECRET` through a publishing-specific encryption key. Short-lived OAuth state is stored in `xPublishingOAuthStates`, bound to the initiating admin session and an HttpOnly browser cookie. The worker refreshes access tokens under the existing publication lock. Failed or ambiguous refreshes require reconnection; they never fall back to personal/login credentials. When an expected platform username is configured, an unverified environment access token is not used. A verified database connection takes precedence over the legacy environment token, so you do not copy `X_USER_ACCESS_TOKEN` manually after connecting. Authorization permits automatic posting when the publishing worker and delivery gates are enabled.

The default publisher uses OAuth 2 user context with `X_USER_ACCESS_TOKEN`, independently of `X_AUTH_*` login configuration. Request the write scopes required by the operator application's current X entitlements: post creation (`tweet.read`, `tweet.write`, `users.read`) and `media` for upload (`media.write` is the deprecated alias still accepted for existing tokens). See the official [post](https://docs.x.com/x-api/posts/create-post) and [media](https://docs.x.com/x-api/media/upload-media) references. An app-only `X_BEARER_TOKEN` is not accepted for publishing.

For an existing application entitled to legacy OAuth 1.0a endpoints, explicitly set `X_PUBLISH_AUTH_MODE=oauth1` plus `X_PUBLISH_CONSUMER_KEY`, `X_PUBLISH_CONSUMER_SECRET`, `X_PUBLISH_ACCESS_TOKEN` and `X_PUBLISH_ACCESS_TOKEN_SECRET`. This mode signs requests with HMAC-SHA1, uploads multipart PNG media to `https://upload.x.com/1.1/media/upload.json` and posts signed form data to `https://api.x.com/1.1/statuses/update.json`, attaching the returned `media_id_string`. It is not used against OAuth-2-only endpoints and is never selected as an automatic fallback. X documents [legacy OAuth 1.0a availability and retirement](https://docs.x.com/fundamentals/authentication/oauth-1-0a/creating-a-signature); confirm that the chosen application's endpoints remain available before enabling it. New applications should use OAuth 2.

Both paths use `x_publications` durable claims shared by scheduled and operator delivery. Sent, sending and unknown records cannot be resent. Explicit failures need operator approval before retry; rate-limited media or post requests persist the provider cooldown and are not retried in the same run. The provider's best-effort Idempotency-Key is additional protection rather than the sole duplicate control. Interrupted sending or ambiguous outcomes require reconciliation, not automatic retry.

Platform publication is automatic when `PUBLISH_ALERTS=true`, the worker is running and publishing credentials are configured. Every publishing path additionally needs a real Centaur permission reference with `store,analyze,distribute,publish` scopes. No per-alert administrator approval is required; the legacy `PUBLICATION_APPROVAL_REQUIRED` flag no longer blocks worker delivery. Suppression is always honored. An explicitly approved operator test uses `npm run x:test -- --alert-id=<stored-divergence-id> --confirm-post`; without confirmation it prints usage. The command is never part of tests, health checks or deployment and performs real paid API activity only when deliberately invoked. No real publication was performed for these corrections.

## Agents

Both adapters expose consensus, trader reputation, exposure and signal records. `integrations/client.ts` validates IDs, HTTP status and the evidence envelope. Local adapter tests exercise callbacks, response construction and failures without a trading platform or orders.

elizaOS: import `createCrowdZeroPlugin({baseUrl})` in the consuming agent. Its plugin contract is checked against installed elizaOS 2.0.5. Virtuals: import `createVirtualsSdkTools(baseUrl)` from `integrations/virtuals/sdk.ts`. Tests construct a real GAME 0.1.14 worker and execute all four functions with controlled transport. See `integrations/README.md`. Hosted agent/platform verification is separate and requires the corresponding account and model environment.

REST and MCP routes, query schemas, returned evidence fields and production rate limits are listed in [`api.md`](api.md).

## Permission and forward proof

The draft in `docs/centaur-data-permission.md` is ready to send after review. Nothing has been sent, and permission is not assumed. Prospective alerts still need elapsed real time for 1D, 7D and 30D outcomes. Missing forward marks stay pending.
