# Accounts implementation and external setup

The public site is `/`; analytics live under `/dashboard`. Old trader, consensus, exposure, proof and report links redirect while preserving query parameters. REST, MCP, report cards and webhook URLs are unchanged.

Better Auth 1.7.30 uses its MongoDB adapter with the existing pooled connection. Authentication collections are `user`, `account`, `session`, `verification` and database rate-limit records. Email and provider identity indexes are unique. Expiring sessions and verification records use TTL indexes. OAuth credentials are encrypted using the authentication secret. New roles default to USER and cannot be supplied by clients.

Personal collections are `personal_following`, `personal_watchlists`, `personal_saved`, `personal_preferences`, `personal_notifications`, `termsAcceptances`, `telegramLinks`, `telegramLinkTokens` and `adminAuditLogs`, `personalScoreSnapshots`, `accountSecurityEvents` and `alertControls`. Personal resources enforce owner IDs from the verified session. Personal data is never added to public REST or MCP responses. Individual account deletion leaves shared analytical datasets intact.

## Credentials and callback registration

Set `APP_URL` to the public origin. Set `BETTER_AUTH_URL` to that same origin and `BETTER_AUTH_SECRET` to a cryptographically random secret of at least 32 characters. Keep the secret stable across deployments. Set the existing `MONGODB_URI` and `MONGODB_DB`. Do not overwrite `.env.local`.

Google: create an OAuth client of type Web application in Google Cloud Console → Google Auth Platform → Clients. Configure branding, audience and the consent screen. Add test users while the application is in testing. Configure authorized JavaScript origins `http://localhost:3000` and the production origin. Add exact redirect URIs `http://localhost:3000/api/auth/callback/google` and `https://YOUR_DOMAIN/api/auth/callback/google`. Put the client ID and secret in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Use only identity scopes. Complete Google's applicable production verification before broad use.

X: use an identity application separate from the publishing application. Register `http://localhost:3000/api/auth/callback/twitter` and `https://YOUR_DOMAIN/api/auth/callback/twitter`; retain `X_AUTH_CLIENT_ID` and `X_AUTH_CLIENT_SECRET`. Identity scopes are `users.read` and `tweet.read`. Set optional `X_AUTH_REQUEST_EMAIL=true` only if the application supports the `users.email` scope; it is off by default. No publishing or offline scope is requested. OAuth state and PKCE remain handled by Better Auth.

If X omits confirmed email, a ten-minute, HTTP-only, browser-bound onboarding state retains the immutable X ID and profile information without creating an account, fabricating an email, or storing provider access tokens. The user supplies an email and opens its verification link in the same browser. Tokens are hashed, expire and cannot be replayed; at most five email submissions are permitted per state. A unique email and unique provider identity are checked again before transactional provisioning. Matching emails never link to existing accounts. The resulting account has only a `twitter` provider, no password and no session issued by the email link. The user signs in with X again and accepts terms before personal access. Returning X users without provider email resolve through their immutable ID and stored verified email. MongoDB must support transactions (Atlas or a replica set); isolated tests use the supported memory adapter. New TTL collections are `xOnboarding` and `xOnboardingClaims`.

Brevo: verify the sender domain and sender address in Brevo's Senders & IP configuration. Add the DNS authentication records shown by Brevo and wait for verification. Create a transactional API key and set `BREVO_API_KEY`; set the verified `EMAIL_FROM`, `EMAIL_FROM_NAME` and monitored `SUPPORT_EMAIL`. Authentication sends actual transactional requests to Brevo; missing configuration disables email authentication. Delivery failures are not represented as successful delivery. Do not enable optional email subscriptions without consent.

Telegram: set `TELEGRAM_BOT_USERNAME` to the bot username without `@`, alongside the existing bot token and webhook secret. Account linking creates a random ten-minute token whose hash is stored in MongoDB. The signed webhook redeems it once from a private chat. Register the existing `/api/webhooks/telegram` HTTPS webhook with Telegram's secret token. Live linking requires deployed HTTPS and authorized bot operations.

## Provider rules and sessions

Automatic and explicit provider linking are disabled. Password creation, provider unlinking and email changes are blocked. Password reset token creation is vetoed for accounts without a credential account. OAuth-only accounts cannot use password reset to acquire credentials. The library identifies accounts by provider and immutable account ID. Same-email OAuth conflicts follow the library's disabled-linking rejection. Authentication responses need further isolated provider and enumeration regression coverage before launch.

OAuth users activate personal features by accepting current terms in `/dashboard/account`. Password registration requires the terms checkbox and records acceptance. Legal drafts are versioned 2026-12-16 and require operator identity, jurisdiction, retention policy and qualified legal review before launch.

Session lifetime is seven days. Private operations re-read the user to reject suspended accounts. Account deletion requires a session created within five minutes and the exact confirmation `DELETE MY ACCOUNT`. Export omits credentials, session tokens and linking token hashes. Exports stream every owned record in bounded batches, including accounts with more than 10,000 records.

## Administration

Assign ADMIN only through a trusted database operator: locate the intended verified document in the `user` collection and set `role` to `ADMIN` using MongoDB administration tools. Never accept role assignment from web clients. `/admin` and every administration API independently check the stored role. User suspension, restoration and session revocation are logged as requested and completed operations. Administrative sync requires both the shared source-permission scopes and the explicit administrator sync flag. Publication approvals alter worker eligibility; uncertain outcomes are never automatically retried.

## Verification and operational limits

Unit and integration coverage includes actual password registration, email verification, password reset and token replay, password hashing, session expiry/revocation, isolated Google/X OAuth callbacks, returning users, provider conflicts, missing X email, role input rejection, private resource ownership, watchlist reference validation, notification deduplication, Telegram token expiry/replay, quiet hours, administrator authorization, audit logging and account deletion isolation. Provider tests use local signed tokens and mocked transports. They do not verify live provider configuration.

Browser coverage includes public and legal pages, authentication pages, responsive navigation, legacy redirects, private API denial, analytical views, MCP discovery, live stored evidence and report cards. Authenticated browser journeys against a real account database and live identity providers still require external configuration and authorized verification. MongoDB auth indexes and email delivery have not been exercised against production accounts.

Personal delivery is disabled unless `PERSONAL_ALERT_DELIVERY_ENABLED=true`. The persistent worker evaluates configured account preferences, quiet hours and frequency. Email requires a verified account address and configured Brevo sender. Telegram requires a verified private-chat association. Sending/ambiguous delivery states are not retried automatically. In-app notifications are generated from actual relevant findings, changed reputation observations and evaluated signal outcomes; absence of a prior score observation does not generate a fabricated score-change event.

New administrative sync additionally requires `CENTAUR_SYNC_AUTHORIZED=true` and a nonempty `CENTAUR_DATA_PERMISSION_REFERENCE`. These gates must represent real permission and approved operations. Existing CLI and bearer-token operations retain their original operator responsibilities. No live sync or publication was invoked by this implementation.

Account export streams all owned records with bounded database batches and omits authentication credentials and linking-token hashes. Follow-derived notification generation bounds follows at 1,000 and watchlists at 100 per evaluation. Full authenticated browser coverage and an independent security review remain release verification work. Public approval/retry controls retain sent, sending and unknown delivery states; definitively failed records require an operator confirmation before reset. Personal ambiguous deliveries remain unknown and are never automatically retried.

Legal source for review: [Nigeria Data Protection Act 2023, NDPC](https://ndpc.gov.ng/wp-content/uploads/2024/03/Nigeria_Data_Protection_Act_2023.pdf). The draft does not establish the operator’s legal basis or claim compliance. Confirm company identity, jurisdiction, contact, rights-request handling, retention, processors, international transfers and lawful liability provisions before launch.

## Demonstration checklist

Open the landing page and five engine pages. Explore `/dashboard`, a trader, asset, historical proof and a report card. Show the methodology and source coverage. Run the isolated test suite to demonstrate password verification and provider-conflict rejection. With approved external credentials, create an account, follow a trader, create a watchlist, save a report and inspect count-based exposure. Demonstrate Telegram linking only after authorized webhook registration. Use a separately assigned administrator for user management. Keep all public and personal publication gates disabled unless explicitly authorized.
