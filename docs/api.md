# REST and MCP API

All public endpoints are read-only. Administrative sync remains on `POST /api/admin/sync` and requires `Authorization: Bearer $ADMIN_TOKEN`; it is not exposed through MCP. `GET /api/cron` is separately protected by `CRON_SECRET`.

## REST

Use `APP_URL` as the base URL. Responses are JSON with a `data` field and `meta` containing the synchronization timestamp, score horizon and source coverage. Horizon values are `1D`, `7D`, or `30D`.

| Route                                | Result                                            |
| ------------------------------------ | ------------------------------------------------- |
| `GET /api/v1/status`                 | Configured service flags and latest coverage      |
| `GET /api/v1/overview`               | Summary counts, findings, consensus and proof     |
| `GET /api/v1/traders`                | Reputation leaderboard                            |
| `GET /api/v1/traders/:id`            | Trader score and call evidence                    |
| `GET /api/v1/consensus`              | Per-asset raw, Centaur and weighted readings      |
| `GET /api/v1/consensus/:asset`       | One asset by ID, symbol or name                   |
| `GET /api/v1/exposure?traderIds=1,2` | Theme counts/correlations; at most 100 trader IDs |
| `GET /api/v1/proof`                  | Signal records and calibration                    |
| `GET /api/v1/reports`                | Findings and evidence-backed alerts               |
| `GET /api/v1/alerts`                 | Logged alerts and outcomes                        |
| `GET /api/v1/snapshots?window=7D`    | Historical consensus snapshots                    |
| `GET /api/v1/assets`                 | Centaur asset catalog                             |

Example:

```sh
curl "$APP_URL/api/v1/consensus/BTC?window=7D"
```

Invalid horizons, IDs and oversized query scopes return 400. Public REST endpoints are limited to 90 requests per IP per minute; MCP to 30; card rendering to 20. MongoDB-backed windows are used in production, with process-local fallback only for local development. Responses return 429 with `Retry-After` when limited.

## MCP

Connect an MCP Streamable HTTP client to `$APP_URL/api/mcp` using POST. Tools:

- `get_trader_score({traderId, window?})`
- `get_consensus({asset, window?})`
- `check_exposure({traderIds})` — at most 100 IDs; reports position counts, not capital weights.
- `get_signal_record({kind?, window?})`

Tool results include `asOf`, score window, coverage, uncertainty/proof values when applicable, and an analytical-use notice. Tool errors return MCP `isError` responses. The endpoint is public and rate limited; do not add secrets or administrative actions to its tool set.

## Agent adapters

See [`../integrations/README.md`](../integrations/README.md) for elizaOS and Virtuals/GAME examples. Local SDK tests use controlled REST responses; deployment to hosted agent platforms must be verified separately.

## Account and administration APIs

The existing public REST and MCP contracts are unchanged. Personal data is served separately:

- `/api/auth/*`: Better Auth handler, including email/password and registered Google/X callbacks. Unconfigured authentication returns unavailable.
- `/api/user/following`, `/watchlists`, `/saved`, `/notifications`, `/preferences`, `/profile`, `/exposure`, `/summary`, `/terms`: replace each suffix beneath `/api/user`. GET reads owned records; supported POST/DELETE operations validate input and enforce ownership. Mutations require the configured application origin. List responses use `rows` and `next`; notifications also return an unread count.
- `GET /api/account/export`: streamed JSON containing owned personal records, without authentication credentials or linking tokens.
- `GET /api/account/sessions`: sanitized active session metadata.
- `POST /api/account/revoke-sessions`, `/telegram-link`, `/telegram-disconnect`, `/delete`: each suffix follows `/api/account`. Deletion requires recent authentication and `confirm: "DELETE MY ACCOUNT"`.
- `/api/administration/*`: independently role-checked operational APIs. See the administration guide for guarded mutation requirements.

Private API responses use `Cache-Control: private, no-store`. Authentication failures, missing terms and invalid operations never grant public REST or MCP access to personal data.
