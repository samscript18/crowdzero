# CROWDZERO

CROWDZERO helps researchers audit public trading calls. Start with a market where the crowd and higher-scoring traders disagree, open the trader records behind that difference, then check whether similar signals held up after the call. Follow traders, save reports, and see when positions in different assets share the same underlying risk.

Built for the [Centaur Builder Challenge](https://www.centaur.io/campaigns/builder-challenge) with the Centaur v2 API, Next.js, and MongoDB.

[Feature guide](docs/features.md) · [Judge walkthrough](docs/builder-challenge.md#live-demo-walkthrough) · [10-minute quickstart](#10-minute-quickstart) · [Centaur data lineage](docs/builder-challenge.md#how-centaur-data-drives-the-product) · [REST and MCP](docs/api.md) · [Telegram channel](https://t.me/crowdzeroalerts)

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

## What CROWDZERO includes

| Area                     | Features                                                                                                                                                                                                                                     |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Market research          | Searchable trader rankings and profiles, call-by-call reputation evidence, raw and weighted market views, bull and bear theses, theme exposure, measured correlations, historical proof and calibration, and evidence-linked market reports. |
| Personal research        | Trader follows, named watchlists, personal exposure, report bookmarks, an in-app inbox, and alert preferences for categories, thresholds, channels, and timing.                                                                              |
| Account and public site  | Email, Google, and X sign-in where configured, email verification, password reset, device/session controls, account export and deletion, Telegram linking, and public methodology, features, FAQs, and status pages.                         |
| Sharing and integrations | Shareable reports and PNG cards, a Telegram broadcast channel and query bot, configured email and Telegram delivery, operator-managed X publishing, REST, MCP, ElizaOS and Virtuals GAME examples, and Centaur and Telegram webhooks.        |
| Operations               | Source coverage, user and session administration, audit logs, alert suppression, publishing previews and failure diagnostics, scheduled refresh, and readiness checks.                                                                       |

The [full feature guide](docs/features.md) maps these capabilities to their routes and explains account, permission, and provider requirements.

## Developer and operator guides

- [Architecture](docs/architecture.md) and [deployment](docs/deployment.md), including the database, worker, and production readiness checks.
- [REST and MCP reference](docs/api.md) and [agent adapter examples](integrations/README.md) for ElizaOS and Virtuals GAME.
- [Integration setup](docs/integration-setup.md) for Centaur, Telegram, X, and optional market data. [Inngest setup](docs/inngest.md) for scheduled sync and delivery.
- [Account setup](docs/accounts.md), [administration](docs/administration.md), and [runtime permission scopes](docs/final-corrections.md).

Run `npm run typecheck` and `npm run build` before release. Check `/api/health` for web liveness and `/api/health?ready=1` for configuration and database readiness. Use the source timestamp, coverage, and actual evidence rows in the workspace to verify that Centaur data reached the product.
