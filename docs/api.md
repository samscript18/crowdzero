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
