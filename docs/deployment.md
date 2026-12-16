# Deployment

For the Vercel Hobby deployment, use [Vercel + Inngest](inngest.md). The Inngest setup replaces the separately hosted worker and Vercel-native cron scheduling described in the legacy options below. Do not run both schedulers.

CROWDZERO stays a single Next.js 16 full-stack application. Deploy the existing repository to Vercel and connect MongoDB Atlas; do not deploy the application until Centaur confirms the allowed data storage and public-derivative scope in writing.

## Configure

1. Set Vercel project framework to Next.js and use the repository's normal `npm run build` command.
2. Add the required secrets from `.env.example` in Vercel's encrypted environment settings. Set `NODE_ENV=production`, `MONGODB_URI`, `MONGODB_DB`, `CENTAUR_API_KEY`, `ADMIN_TOKEN`, and `CRON_SECRET`. Set `APP_URL` to the deployed HTTPS origin. Never add `.env.local` to Git.
3. Keep `PUBLISH_ALERTS=false` until Centaur permission, account permissions, destinations and delivery checks are complete.
4. Allow the Vercel egress address/network policy to reach Atlas, and place the Vercel function region near the Atlas region.
5. Run `npm run build` and configure a scheduler to call `GET /api/cron` with `Authorization: Bearer <CRON_SECRET>`. The cron route syncs and publishes only when the publication flag is enabled. `maxDuration=300` is already set. Confirm the selected Vercel plan and its current cron schedule/duration limits before choosing hourly runs; the current sync may exceed a short function window.
6. Once deployed and permission is confirmed, preview webhook URLs with `npm run webhooks:register -- --service=telegram` and `--service=centaur`; add `--apply` only after validating the public receiver and provider scopes.

## Jobs and recovery

The API route and local `npm run worker` use a MongoDB lease lock to avoid overlapping sync and alert-publication jobs. The local worker is a persistent Node process and is not the Vercel execution model. Vercel invokes the protected cron route for scheduled work. Full Centaur reconciliation is currently performed by `syncData(true)`; request-budget and function-duration behavior must be reviewed against actual history coverage before enabling frequent full runs. Failed resources appear in `coverage`; inspect those records after the first authorized sync.

Pagination is bounded by per-resource page limits and an 850-request process budget, but in-progress cursors are not yet durably checkpointed between invocations. An interrupted/incomplete resource is marked partial and may restart from its original cursor on the next sync. Do not use a scheduled full backfill as a substitute for resumable checkpoints on a large data set.

## Operations

- `GET /api/v1/status` is the readiness/connection summary; it reports configured flags and coverage without returning credentials.
- `npm run connections -- --live` performs read-only upstream checks.
- `POST /api/admin/sync` requires `ADMIN_TOKEN`.
- `GET /api/cron` requires `CRON_SECRET`.
- Centaur and Telegram callbacks require their configured signature/secret headers; register only after deployment.
- Public REST, MCP and image-card requests have Mongo-backed rate limits (local development uses a process-local fallback).
- Configure platform logs/alerts and Atlas backups/retention before launch. No live host has been configured or tested by this repository workflow.

## Release gates

Centaur written permission, correct production credentials, the chosen Vercel plan/schedule, public HTTPS webhook registration, real X write/media scopes, and explicit approval for any real post remain operator tasks. Public redistribution must stay disabled until Centaur confirms rights.

## SaaS account release configuration

Follow [accounts](accounts.md) for exact Google/X callback registration and Brevo sender verification. Set a stable `BETTER_AUTH_SECRET` of at least 32 random characters; `BETTER_AUTH_URL` must use the same HTTPS origin as `APP_URL`. Configure the existing MongoDB database and its network access. Missing identity or email credentials disable the corresponding methods.

Deploy the Next.js web app with `/api/inngest` and follow [Inngest setup](inngest.md); a separately hosted worker is optional for traditional hosting. Configure `TELEGRAM_BOT_USERNAME`, register the existing HTTPS Telegram webhook and preserve the webhook secret. Personal delivery additionally requires `PERSONAL_ALERT_DELIVERY_ENABLED=true` and user channel consent. Leave public and personal publication gates off during deployment verification. Existing cron and bearer-token integrations keep their original contracts.

Before external release, complete live identity/email/webhook verification, approve source permissions and review legal drafts and retention. No live deployment, provider login, transactional email or social post was performed by this implementation. `npm run build` now runs the verified `next build --webpack` command and is explicitly selected in `vercel.json`. Run `npm run release:check` with production environment values, and use `/api/health?ready=1` for readiness. See [targeted corrections](final-corrections.md) for the mandatory runtime source-permission scopes.

## Local worker delivery cadence

`npm run worker` starts the local scheduler using `.env.local`. It checks delivery every minute with bounded batches independently of whether the hourly sync succeeds. A personal-delivery error does not prevent channel publishing. Hourly and queued syncs still refresh source data; new channel alerts must satisfy the existing freshness window. Do not run this worker alongside Inngest scheduling. Users must accept the current terms themselves in account settings before personal external delivery begins. Starting the web server alone does not start the scheduler.
