# Final targeted corrections

## X identity onboarding

Existing Google and X callback URLs do not change. X login uses only `X_AUTH_CLIENT_ID` and `X_AUTH_CLIENT_SECRET`, with identity scopes `users.read` and `tweet.read`. Optional `X_AUTH_REQUEST_EMAIL=true` requests `users.email` only for applications entitled to that scope. Without confirmed email, the user provides an address and verifies it in the same browser before any account exists. No placeholder email is generated. Onboarding and verification expire after ten minutes. A maximum of five submissions per state, unique hashes, single-use verification, unique provider/email indexes and transactional provisioning prevent replay, duplicates and cross-provider linking. The immutable X ID remains authoritative; the account can only authenticate with X. Email links never issue a session or create credentials. Existing users whose X response lacks email sign in through the stored verified identity. Unverified users cannot obtain personal access.

Required external configuration: stable BETTER_AUTH_SECRET of at least 32 characters, matching HTTPS APP_URL/BETTER_AUTH_URL in production, X identity credentials/callback registration, and Brevo key plus verified EMAIL_FROM for the onboarding email. MongoDB authentication requires transactions: Atlas or a replica set. Do not enable provider-email scopes your identity application cannot request. Do not reuse login credentials for publishing.

## Centaur permission scopes

Credentials, administrator roles, bearer tokens, successful prior syncs and challenge participation do not establish permission. All applicable paths use the same runtime policy before source access, network requests, persistence, analysis or distribution. This includes direct provider access, storage/read-model helpers, warm analysis caches, CLI/worker/cron/bearer/admin sync, webhook receipt/persistence, public pages and metadata, REST/MCP, cards, personal derived data and social distribution.

Set `CENTAUR_DATA_PERMISSION_REFERENCE` to the operator's real written approval record and `CENTAUR_ALLOWED_OPERATIONS` to the exact granted operations:

| Operation | Required scopes |
| --- | --- |
| Provider ingestion/webhook registration/processing | ingest,store |
| Source or derived persistence | store |
| Internal analysis/read access | analyze |
| Analytical web/REST/MCP/cards and user-facing derived data | analyze,distribute |
| Source-based public/personal publication | store,analyze,distribute,publish |

The distribution grant must cover the actual output fields, evidence excerpts, reports/cards and intended agent clients. Do not enable a broader scope than the written permission. No grants are enabled automatically or added to `.env.local`. Old stored records do not bypass the current policy. Source-free status/liveness, authentication and personal privacy controls remain usable. Exports without distribution rights retain owner data and references while omitting licensed score snapshots and derived report/notification content. Already published external data cannot be recalled by a runtime flag; revocation also requires the operator's retention/removal/cache-purge process.

For explicitly authorized existing-data local testing, set `CENTAUR_LOCAL_TESTING=true` outside production. This permits local storage/analysis, never provider ingestion or publication. HTTP/SSR/MCP testing also needs a random `CENTAUR_LOCAL_TEST_TOKEN` of at least 32 characters, supplied as `x-crowdzero-local-test-token`. Stdio tools require the explicit local-testing flag. Never expose or enable local-testing mode in production. Unit tests use synthetic, scoped fixtures; their setup does not grant provider ingestion.

## X publishing

Default: `X_PUBLISH_AUTH_MODE=oauth2` and an operator-owned `X_USER_ACCESS_TOKEN` with `tweet.read`, `tweet.write`, `users.read` and `media` permissions (existing `media.write` tokens remain compatible). It uploads the PNG through `/2/media/upload`, then attaches the returned media ID to `/2/tweets`. App-only X_BEARER_TOKEN and X_AUTH_* login credentials are not publishing credentials.

Legacy, only where the application is entitled: `X_PUBLISH_AUTH_MODE=oauth1` with X_PUBLISH_CONSUMER_KEY, X_PUBLISH_CONSUMER_SECRET, X_PUBLISH_ACCESS_TOKEN and X_PUBLISH_ACCESS_TOKEN_SECRET. This signs legacy text/form requests and multipart media-upload requests. There is no automatic fallback between modes or API generations. Provider entitlement, write permissions and any retirement restrictions remain external prerequisites. See [the integration guide](integration-setup.md#x) and its official X references.

Durable `x_publications` records serialize each alert across processes and both operator/scheduled paths. They retain attempts, status, post ID and provider retry timestamp. Media/post throttles return without posting/reposting and wait until the persisted cooldown expires. Network uncertainty, 5xx responses, missing success IDs, and failed success-record persistence remain blocked for reconciliation. A provider Idempotency-Key is used where supported but is not trusted as the only duplicate control. Definitive failures require an explicit operator retry; sent, sending and unknown states are never reset by retry controls.

Keep PUBLISH_ALERTS and PERSONAL_ALERT_DELIVERY_ENABLED false until publication is explicitly authorized. PUBLICATION_APPROVAL_REQUIRED controls scheduled per-alert approval. `npm run x:test -- --alert-id=... --confirm-post` is an explicit operator action, checks source permission and suppression, and uses the same durable claim as the worker. It is never executed by automated tests or health checks. No real posts or paid provider requests were performed during these corrections.

## Deployment

`npm run build` is now exactly `next build --webpack`; `vercel.json` selects Next.js and that command. Existing webhook/cron route contracts and the separately hosted persistent worker are retained. `GET /api/health` is source-free liveness; `GET /api/health?ready=1` validates production configuration and database reachability, returning only ready/not_ready with no-store caching. Configure the host's readiness probe against the second endpoint. Liveness is not proof of integration readiness or a grant of data rights.

Run `npm run release:check` against the deployment environment before release. It reads `.env.local` only if that file exists and prints variable names/issues, never values. Validation rejects production local-testing mode, unsupported scopes, scope/reference mismatches, incomplete publishing credentials and inconsistent origins/identity configuration. The normal build does not contact providers, send emails, register webhooks, synchronize Centaur or publish messages. A release needs correct HTTPS origins/callbacks, verified Brevo sending, MongoDB network/replica configuration, actual Centaur grants and separately approved provider/webhook verification.

## Verification performed

The complete unit/integration suite passed 66 tests with real outbound network disabled and injected provider transports. The browser suite passed 11 tests against a local production server with all source scopes and publication disabled. One live-evidence test was deliberately skipped because that requires an explicit source distribution grant or authorized local-testing configuration (`CENTAUR_TEST_ANALYTICS=true` with appropriate server permission and, for local HTTP testing, the matching local-test token). No fake source approval was granted to make that test run.

TypeScript, Prettier, whitespace checks and the configured production build passed. `npm run release:check` correctly rejected the existing development configuration for two production issues: APP_URL must be public HTTPS and BETTER_AUTH_URL must match that HTTPS origin. `.env.local` was not changed. Real X login/onboarding, Brevo delivery, provider write entitlements, real publication and deployed webhook verification were not exercised. No real posts or paid provider requests were made.

For an X error displayed on `x.com/i/oauth2/authorize` before CROWDZERO receives a callback, verify OAuth 2.0 is enabled on the app, select a confidential Web App type, confirm the OAuth 2 Client ID is from that same app and register the exact callback shown in the request. For local development that is `http://localhost:3000/api/auth/callback/twitter`, without a trailing slash; `127.0.0.1` is a different redirect. Restart the server after credential changes and begin a fresh sign-in from CROWDZERO. Such a provider-side error precedes email onboarding and token exchange; the screenshot alone cannot identify the incorrect portal setting.
