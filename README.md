# CROWDZERO

CROWDZERO helps researchers audit public trading calls. Start with a market where the crowd and higher-scoring traders disagree, open the trader records behind that difference, then check whether similar signals held up after the call. Follow traders, save reports, and see when positions in different assets share the same underlying risk.

Built for the [Centaur Builder Challenge](https://www.centaur.io/campaigns/builder-challenge) with the Centaur v2 API, Next.js, and MongoDB.

[Judge walkthrough](docs/builder-challenge.md#live-demo-walkthrough) · [10-minute quickstart](#10-minute-quickstart) · [Centaur data lineage](docs/builder-challenge.md#how-centaur-data-drives-the-product) · [REST and MCP](docs/api.md) · [Telegram channel](https://t.me/crowdzeroalerts)

## How to review CROWDZERO

Each [judging criterion](https://www.centaur.io/campaigns/builder-challenge) is worth **25%**.

| Criterion                          | What to inspect                                                                                                                                                                                                                                              |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Centaur data drives the product    | Trace Centaur positions, lifecycle events, and history through [the data pipeline](docs/builder-challenge.md#how-centaur-data-drives-the-product) into a trader score or market view.                                                                        |
| Originality, creativity, and reach | Compare the raw crowd with reputation-weighted positioning, inspect shared risk, and follow how findings can reach researchers through [reports, Telegram, REST, and MCP](docs/builder-challenge.md#originality-and-reach).                                  |
| Works end to end                   | Follow the [live-demo walkthrough](docs/builder-challenge.md#live-demo-walkthrough) from the latest source update to a trader, asset, and evaluated signal. Review [what has been verified](docs/builder-challenge.md#verification-and-submission-evidence). |
| Docs and demo                      | Run the [quickstart](#10-minute-quickstart), then use the [recording outline](docs/builder-challenge.md#recording-outline) to review the live workflow.                                                                                                      |

## 10-minute quickstart

Use **Node.js 22.12+** and npm. This path runs the public site and deterministic engine tests without connecting a Centaur account. Installation time depends on your network.

```sh
git clone --branch dev https://github.com/samscript18/crowdzero.git
cd crowdzero
npm ci
npm run dev
```

1. Open [the homepage](http://localhost:3000), [features](http://localhost:3000/features), and [methodology](http://localhost:3000/methodology).
2. Open [the dashboard](http://localhost:3000/dashboard). A guest is redirected to sign-in with the original destination preserved. Provider sign-in and analytics need an operator-configured environment.
3. In a second terminal, run `npm test`. The suite uses synthetic inputs and isolated transports to exercise scoring, historical evidence, account handling, and delivery logic. For a focused scoring check, run `node --import tsx --import ./tests/setup.ts --test tests/engines.test.ts`.

**To review real data**, use an operator-configured deployment and a verified reviewer account. For an authorized self-hosted setup, copy [.env.example](.env.example) to `.env.local` if it does not exist. Configure MongoDB, identity, and the Centaur scopes actually granted for your deployment. Run `npm run sync` only after confirming the intended ingestion and storage scopes. The first backfill is separate from the quickstart. See [deployment](docs/deployment.md), [account setup](docs/accounts.md), and [Centaur data permissions](docs/final-corrections.md#centaur-permission-scopes).

## Product map

| Area                 | Canonical route                                                                                                       | What to inspect                                                            |
| -------------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Overview             | `/dashboard`                                                                                                          | Source time, divergences, leaders, recent findings                         |
| Reputation           | `/dashboard/traders`, `/dashboard/traders/:id`                                                                        | Call history, score, evidence integrity, and specialists                   |
| Market views         | `/dashboard/consensus`, `/dashboard/consensus/:assetId`                                                               | Raw, reputation-weighted, and Centaur smart-group readings where available |
| Shared risks         | `/dashboard/exposure`, `/dashboard/my-exposure`                                                                       | Theme overlap and position counts across followed traders                  |
| Past results         | `/dashboard/proof`                                                                                                    | Point-in-time tests, sample sizes, and missing or unresolved outcomes      |
| Market reports       | `/dashboard/reports`, `/dashboard/reports/:id`                                                                        | Findings linked to underlying evidence                                     |
| Personal workspace   | `/dashboard/following`, `/dashboard/watchlist`, `/dashboard/saved`, `/dashboard/notifications`, `/dashboard/settings` | Research lists, saved reports, alerts, and account controls                |
| Operator diagnostics | `/dashboard/source-status`, `/admin`                                                                                  | Restricted source coverage, system health, and delivery history            |

Where offered, evaluation horizons are `1D`, `7D`, and `30D`. The repository includes [the engine implementation](src/lib/engines.ts) and [scoring tests](tests/engines.test.ts). Exposure measures position counts. Historical returns exclude trading costs and sizing, and public calls do not establish brokerage fills.

## Developer and operator guides

- [Architecture](docs/architecture.md) and [deployment](docs/deployment.md), including the database, worker, and production readiness checks.
- [REST and MCP reference](docs/api.md) and [agent adapter examples](integrations/README.md) for ElizaOS and Virtuals GAME.
- [Integration setup](docs/integration-setup.md) for Centaur, Telegram, X, and optional market data. [Inngest setup](docs/inngest.md) for scheduled sync and delivery.
- [Account setup](docs/accounts.md), [administration](docs/administration.md), and [runtime permission scopes](docs/final-corrections.md).

Run `npm run typecheck` and `npm run build` before release. Check `/api/health` for web liveness and `/api/health?ready=1` for configuration and database readiness. Use the source timestamp, coverage, and actual evidence rows in the workspace to verify that Centaur data reached the product.
