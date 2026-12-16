# CROWDZERO

The audit layer for social trading: reputation, consensus, exposure, proof and intelligence, built on Centaur v2 and MongoDB Atlas.

## Run locally

Requires Node.js 22.12+ and npm. The tested environment uses Node 26.

1. Run `npm ci`.
2. Copy `.env.example` to `.env.local` **only if you do not already have a local environment file**.
3. Set `CENTAUR_API_KEY` and `MONGODB_URI`. The database defaults to `crowdzero`.
4. Obtain Centaur's written confirmation for the intended storage scope before ingestion. Then run `npm run sync` for the default 90-day history. Pagination may take several minutes; permission failures and truncated selections appear under Settings → Source coverage.
5. Run `npm run dev` and open `http://localhost:3000`. The public website is `/`; analytics are under `/dashboard`.
6. For Vercel Hobby, connect [Inngest](docs/inngest.md) to run scheduled updates and notifications without a separate worker. The optional `npm run worker` remains available for traditional hosting.

The web server displays an honest empty state before the initial sync. It never silently substitutes example traders, fabricated scores, or mock backtests. Without MongoDB, development can use the ignored `data/` JSON store; production requires MongoDB.

## Product

| Surface      | Route                               | Function                                                                               |
| ------------ | ----------------------------------- | -------------------------------------------------------------------------------------- |
| Overview     | `/dashboard`                        | Divergences, reputation leaders, consensus history, crowding and findings              |
| Traders      | `/traders`, `/traders/:id`          | Search, sorting, follows, scores, integrity, specialists and call evidence             |
| Consensus    | `/consensus`, `/consensus/:assetId` | Raw, Centaur smart, reputation-weighted positioning and opposing theses                |
| Exposure     | `/exposure`                         | Theme network, position concentration, My follows and measured correlations            |
| Proof        | `/proof`                            | Next-call cohort tests, calibration, captured baseline results and full alert outcomes |
| Intelligence | `/reports`, `/reports/:id`          | Evidence reports and downloadable share cards                                          |
| Methodology  | `/methodology`                      | Formula, assumptions, source coverage and statistical limits                           |
| Integrations | `/integrations`                     | MCP, REST and agent setup                                                              |
| Settings     | `/settings`                         | Connections, channel status, protected sync and source completeness                    |

All analytic pages support `?window=1D`, `7D`, or `30D`. Signed-in follows, watchlists, bookmarks and alert preferences persist in MongoDB. Telegram bot subscriptions and account links are stored separately. See [account setup and verification](docs/accounts.md). Framer Motion respects reduced-motion preferences; loading, retry, empty and success states are included. Recharts draws the real consensus, score and calibration histories.

## Five engines

1. **Reputation:** squared-error advantage against entry crowd positioning; score starts at 50 and is bounded to 0–100. Retrospective calls carry quarter weight. Assumed/generated opening calls do not score. Age half-life is 90 days. Verified requires score ≥80 and ≥25 calls.
2. **Consensus:** distinct traders are weighted continuously by reputation; a qualifying same-asset specialist score overrides the global score. Hedged traders contribute half to each direction. Centaur's smart-group long share is derived from its counts; its net positioning percentage is displayed separately.
3. **Exposure:** curated or external theme classifications, optional measured 90-day correlations, and followed-trader overlap. Units are always counts of positions, never capital weights.
4. **Proof:** next-call tests use scores based only on outcomes mature before that call. Reconstructed divergence tests replay past live entry events and compare both sides against the same position's direction-adjusted fixed-window return, with at most one qualifying sample per asset per day. Centaur baseline comparisons require preserved historical snapshots and marks. No current baseline is passed off as a historical signal. Misses and missing outcomes stay visible.
5. **Intelligence:** divergences, consensus shifts, shared theme crowding, highly rated trader adds/reversals and ended theses backed by Verified traders. Every finding contains evidence identifiers.

Read `/methodology` and `src/lib/engines.ts` for parameters. This implementation is an adaptation of the proposal, not an independently audited implementation of the Credence system. Consensus shares are a belief proxy, not probability estimates. See [REST and MCP API documentation](docs/api.md) for endpoint schemas and limits.

## External data

The built-in Twelve Data adapter, credential diagnostics and registration tools are documented in [local integration setup](docs/integration-setup.md). Start with `npm run connections`; it exposes no secret values. `npm run market-data` previews your instrument map before any provider call. Live prices require a provider key and reviewed mappings; mocked test prices are never written into the application.

Set `THEME_DATA_URL` to an HTTPS endpoint returning:

```json
[{ "assetId": 1, "theme": "Bitcoin ecosystem" }]
```

Set `PRICE_DATA_URL` to an HTTPS endpoint returning daily closes for assets identified by **Centaur asset ID**:

```json
[{ "assetId": 1, "date": "2026-12-01", "close": 90000 }]
```

Provide at least 91 days per asset. The correlation engine aligns exact return intervals and requires at least 30 common observations. No provider is selected automatically, and no measured correlations are invented when the feed is missing. The curated local taxonomy is in `src/lib/themes.ts`; unknown assets remain explicitly unclassified.

## REST and MCP

Public read routes: `/api/v1/status`, `/overview`, `/traders`, `/traders/:id`, `/consensus`, `/consensus/:symbolOrId`, `/exposure?traderIds=1,2`, `/proof`, `/reports`, `/reports/:id`, `/alerts`, `/snapshots`, `/assets`. Each suffix follows `/api/v1`. Evaluation windows use `?window=7D`.

MCP Streamable HTTP: `/api/mcp`. Stdio: `npm run mcp`.

Tools: `get_trader_score`, `get_consensus`, `check_exposure`, `get_signal_record`. The MCP SDK implements protocol initialization and tool discovery; this is not a custom JSON-RPC imitation. [Agent adapter instructions](integrations/README.md) cover elizaOS and Virtuals GAME templates. They require framework integration in the consuming agent project; neither has been published to an external platform.

## Webhooks and jobs

- Centaur receiver: `POST /api/webhooks/centaur`. Configure `CENTAUR_WEBHOOK_SECRET`. Raw-body HMAC-SHA256, constant-time comparison, 300-second timestamp tolerance, duplicate event IDs and durable queueing are implemented. Register the HTTPS endpoint in Centaur Settings; this repository does not register it automatically.
- Telegram receiver: `POST /api/webhooks/telegram`. Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET`, and register it with Telegram using `secret_token`. Commands: `/start`, `/stop`, `/list`, `/follow trader 123`, `/follow asset 1`, `/follow theme Theme name`, `/unfollow ...`, `/score 123`, `/consensus BTC`.
- Vercel + Inngest: deploy `/api/inngest` with the app and follow [setup](docs/inngest.md). The continuous `npm run worker` is an alternative for traditional hosting, not required on Vercel.
- Syncs also persist MongoDB read models and per-trader score histories. Page requests read these compact results; profile and report evidence is hydrated on demand. `npm run materialize` rebuilds those results from already-synced history without calling Centaur.
- `GET /api/cron`: alternative scheduled sync, authenticated by `Authorization: Bearer CRON_SECRET`. A platform with a five-minute function timeout may be too short for the initial historical backfill; perform that with the CLI worker.
- `POST /api/admin/sync`: requires `Authorization: Bearer ADMIN_TOKEN`. `?full=true` requests full reconciliation.

Set long random `ADMIN_TOKEN`, `CRON_SECRET` and webhook secrets before enabling those routes. Missing secrets deny access; no shared default is used. Keep `.env.local` out of Git.

## Publishing

The X card renderer is `/api/cards/:reportId` and produces a downloadable 1200×630 PNG. Telegram alerts use the bot API. X text publication uses a user access token in `X_BEARER_TOKEN` with write permission; the token's name does not imply an app-only token can publish.

Automatic external publication is disabled unless `PUBLISH_ALERTS=true`. Configure `TELEGRAM_CHANNEL_ID` for public channel delivery and make the bot a channel administrator. Delivery status is stored per destination so successfully delivered alerts are not resent on ordinary retries. No external post or message was sent as part of building the app.

## Verification

```sh
npm test
npm run typecheck
npm run build
npx playwright install chromium
npm run dev
npx playwright test
```

Tests cover integrity exclusion, age decay, contrarian rewards, point-in-time reputation, late sources, conviction cutoff, hedged consensus, follow counts, historical baseline boundaries, Wilson intervals and webhook signature tampering. Browser tests cover navigation, mobile overflow, follows, horizon changes, mutation authentication and the MCP protocol.

Live verification on 13 December 2026 synced 731 traders, 18,082 events and 1,729 open positions. The engine/security suite and browser workflow checks passed, including live profile evidence and PNG report rendering. Atlas latency can make cold reads take several seconds; loading states remain visible while streamed routes complete. Browser checks use longer waits for those real network operations.

## Deployment and limits

Deploy Next.js to Vercel with MongoDB Atlas secrets and connect [Inngest](docs/inngest.md) for background jobs. No separate worker host is required. Atlas network access and the database user must permit the deployment environment. No cloud deployment was performed by this build.

Centaur pagination has a bounded request budget. Partial selections and unavailable scopes remain labelled in coverage. Historical entry crowd reconstruction is left-censored by the retrieved event range and later source corrections. Backtests from reconstructed history are weaker evidence than the timestamped forward record. Source licensing and permission to store/republish derived data still need confirmation from Centaur before public launch.

Public posts do not establish actual fills. Fixed-window returns exclude fees, funding, leverage and sizing. A reputation score is not an accuracy probability or a trade recommendation.

## Deployment and release gates

CROWDZERO is a Next.js full-stack application. API routes, webhooks, report-card rendering, and the REST/MCP surfaces run inside the Next.js app; MongoDB Atlas stores synchronized data and delivery records. See [deployment](docs/deployment.md) for host setup and [data permission](docs/centaur-data-permission.md) for the written Centaur approval required before public release. Public alerts are off by default. Do not run the initial sync until the permitted storage scope is confirmed.

## X publishing

X API v2 post creation and media upload use `X_USER_ACCESS_TOKEN` with `tweet.write` and `media.write`, as specified in the current X endpoint docs. OAuth 1.0a uses only explicitly selected legacy endpoints for entitled existing applications; see the targeted correction guide. Publishing is gated by `PUBLISH_ALERTS=false`. To deliberately publish one stored divergence card after approval, see [X setup](docs/integration-setup.md#x).

## SaaS accounts and public website

The public product, methodology, developer, contact and legal pages share a responsive light interface. Legacy analytical links redirect into `/dashboard` and preserve query parameters; report cards and REST/MCP/webhook contracts keep their original URLs. `/dashboard/settings` contains personal account settings; source diagnostics remain at `/dashboard/source-status`.

Better Auth 1.7.30 supplies email/password, Google and X identity flows through MongoDB. Providers cannot be linked or changed. Unconfigured methods are disabled. [Account configuration](docs/accounts.md) lists exact OAuth callbacks, Brevo setup, the new environment variables and verification boundaries. Legal drafts require operator details and qualified review.

Private workspace features include persisted trader follows, watchlist CRUD, report bookmarks, derived exposure, notifications, preferences, account export/deletion and Telegram linking. `/admin` checks the stored ADMIN role for every operation. Operator-triggered sync additionally requires explicit environment authorization and a recorded Centaur permission reference. Alert suppression is honored by the existing delivery worker. New personal delivery is disabled by default and requires `PERSONAL_ALERT_DELIVERY_ENABLED=true` plus individual channel preferences. No publication or email delivery was performed during implementation.

`npm run build` uses the verified webpack production build. `vercel.json` explicitly uses that command. Readiness is `/api/health?ready=1`; liveness is `/api/health`.

See [final targeted corrections](docs/final-corrections.md) for X email onboarding, Centaur permission scopes, durable publication state and deployment checks.
