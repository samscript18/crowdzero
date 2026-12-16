# Vercel Hobby + Inngest

The website, API routes and background functions deploy together on Vercel. Inngest invokes signed HTTP requests at `/api/inngest`; you do not deploy or keep `npm run worker` running. No Vercel-native cron entries are needed.

## Connect production

1. Create an Inngest account and install its [Vercel integration](https://www.inngest.com/docs/durable-execution/deploying-functions/platforms/vercel) for this project. Select the correct Inngest production environment. This can provide the event and signing keys and sync functions after deployments. Alternatively, enter the keys and sync the production `/api/inngest` URL in Inngest yourself.
2. In Vercel **Production** environment variables, set `INNGEST_EVENT_KEY` and `INNGEST_SIGNING_KEY` from that Inngest environment. Do not put either key in client-visible variables or Git.
3. Set `BACKGROUND_JOBS_ENABLED=true`, `INNGEST_DEV=false`, and the existing `CENTAUR_SYNC_AUTHORIZED=true` only when source ingestion is authorized. Keep actual Centaur permission scopes and approval reference. `APP_URL` and `BETTER_AUTH_URL` must match the production HTTPS domain. Configure the same Atlas database for the website and functions.
4. Keep delivery off during initial verification (`PUBLISH_ALERTS=false`, `PERSONAL_ALERT_DELIVERY_ENABLED=false`). Connecting Inngest does not grant publishing permission.
5. Redeploy. Check that Inngest discovers four application functions: sync-market-data, publish-market-updates, scan-personal-notifications, and deliver-user-notifications. The SDK also registers a failure handler for sync-market-data, so the dashboard reports five functions. With production keys configured, the SDK verifies requests to `/api/inngest`; this endpoint does not use account login or `CRON_SECRET`.
6. Ensure Vercel Deployment Protection permits Inngest to reach that endpoint. Prefer Vercel's production domain rather than a protected preview. Do not disable application authentication. Check the integration documentation for deployment-protection settings available on your plan.
7. Run `npm run release:check` with production values. Check `/api/health?ready=1`. Trigger a data update from Administration, then observe its steps in Inngest and check source coverage. Do not assume keys alone prove the remote connection works.

Background handlers run only when enabled. On Vercel, production mode additionally requires `VERCEL_ENV=production`, so copying settings into a preview does not start provider syncs or send alerts. Production credentials must never be used with the local Dev Server.

## Schedule and recovery

- Every five minutes, the sync function checks the durable webhook queue and last update. An incremental update is due when the last committed data is at least five minutes old. Queued webhooks and forced admin updates can bypass that freshness check. A successful full reconciliation is due once daily.
- A signed Centaur webhook is saved in MongoDB before sending an Inngest event. If event submission fails, the periodic queue check recovers it. It remains queued if critical source coverage is incomplete.
- Provider pages and mapped price instruments are individual durable steps. Completed responses are stored in expiring MongoDB checkpoint chunks. Inngest receives small checkpoint references, not full source records, messages or API credentials. Time ranges and the source generation are pinned for each run so replay does not move the query window.
- The workflow renews the same MongoDB sync lock used by existing CLI/admin syncs. Lock ownership is checked before new requests or writes. If ownership is lost, the stale run stops. Failed workflows release their owned lock; an expired lease recovers from process termination.
- Dataset commit, signal recording and each evaluation-window read model are distinct steps. Existing snapshot and alert identities make repeated finalization duplicate-safe. Existing source pagination caps remain; incomplete coverage is not advertised as a complete history. Very large datasets can still exceed the existing page caps or a 300-second calculation step and require further partitioning.
- Public publishing and personal delivery are separate scheduled functions, checked every minute and also triggered immediately after a sync. Signed Centaur webhooks already enqueue sync work immediately without waiting for the periodic check. Each batch attempts at most four external deliveries and stops starting new deliveries after two minutes. Remaining work is picked up by subsequent scheduled runs. Existing sent/sending/unknown protections prevent blind repeats after uncertain network outcomes. Long-running jobs skip overlapping invocations. Source delays, retries, backlogs, quiet hours and account frequency preferences can delay an alert beyond one minute.
- Personal preferences are scanned in pages of 100; the scan supports up to 10,000 accounts before requiring partitioning. Each user gets an independent, concurrency-limited function with their consent, quiet hours and frequency checks preserved. Only their internal user ID is sent as event data; email addresses and notification contents stay in MongoDB.
- Immediate personal market deliveries expire when either the update time or notification creation time is more than 30 minutes old. Only unsent enabled channels are marked `expired`; the inbox record and read status remain intact. Newly detected historical source events also expire, so backfills do not appear as live news. Security updates and daily/weekly preferences retain their existing delivery behavior. Public Telegram broadcasts use the same 30-minute source/detection limit; X publishing retains its existing policy. Telegram messages label update, detection and send times in UTC and flag older scheduled updates as delivered later.
- The existing authenticated `/api/cron` and admin sync endpoints enqueue the sync when Inngest mode is enabled and return HTTP 202 with `queued: true`. Their former inline behavior remains when disabled. Keep existing bearer secrets for callers using those endpoints. Do not schedule both the legacy worker and Inngest against the same deployment.

Inngest retries failed steps; an external side effect may have occurred before a response was lost. Do not manually reset sent/sending/unknown delivery records just to retry a job.

## Test one X post from the website

Sign in as the administrator and open `/admin/publications`. Under **Publish one analysis to X**, select a recent unpublished trader-disagreement analysis, inspect its text and report image, and click **Publish this analysis to X**. This sends one real post using the existing connected platform publishing account; it does not enable automatic publishing or send to Telegram. The source publishing permission is still required. The result includes a link built from X's confirmed post ID.

Already sent, pending, uncertain, failed and suppressed records are excluded from the preview list. If no recent unpublished analysis is available, wait for a new qualifying update. If a request fails or its outcome cannot be verified, inspect the persistent publishing records before retrying. Refreshing the page never clears delivery records. The server records the verified administrator and action in the activity log.

## Local development

Use a disposable database and test provider transports. Set `INNGEST_DEV=true`, `BACKGROUND_JOBS_ENABLED=true`, and only approved source/delivery permissions. Start Next.js and the [Inngest Dev Server](https://www.inngest.com/docs/local-development) with the serve URL `http://localhost:3000/api/inngest`. The Inngest CLI can be run using `npx inngest-cli@latest dev -u http://localhost:3000/api/inngest`.

## Costs and limits

The default cadence is configurable in Vercel Production environment variables:

```env
INNGEST_MARKET_REFRESH_MINUTES=5
INNGEST_ALERT_CHECK_MINUTES=1
```

Both settings accept positive whole minutes that divide 60 (1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 30 or 60). The sync freshness gate uses the same market interval as its cron. Leave these variables unset to use the defaults. Redeploy and verify the updated schedules in Inngest after changes. Webhook and post-sync event triggers remain immediate regardless of these intervals.

At the default cadence, a 30-day month has 8,640 scheduled sync invocations and 86,400 scheduled publishing/preference-scan invocations combined, before steps, per-user deliveries, retries and webhook events. This is not an Inngest Free-tier configuration: its [current pricing](https://www.inngest.com/pricing) includes 50,000 executions per month, and both function runs and steps count. Disabled jobs still incur a function invocation when scheduled. Longer configurable intervals reduce polling usage; they do not guarantee the workload fits a free plan. No plan is upgraded automatically.

The Centaur client retains its existing request budget and HTTP 429 retry behavior. Account-specific provider quotas and data update frequency have not been verified; check those limits before relying on five-minute polling. Polling faster does not make delayed provider data arrive earlier.

This avoids Vercel Hobby's native cron frequency limit because Inngest schedules HTTP invocations. It does not remove Vercel function duration, bandwidth or compute limits. The route sets `maxDuration=300` and SDK checkpointing stops after 180 seconds; an individual slow step must still fit the route limit. More users, provider pages, retries, webhook events and frequent schedules consume Inngest and Vercel allowances. Monitor both dashboards and review current plan limits. No free-tier capacity or production delivery is guaranteed by the SDK.

This integration has local fixture coverage; live production registration, scheduling, provider permissions and delivery must be verified after connecting your accounts. No Inngest account, live event, provider sync, email or public post was created during implementation.
