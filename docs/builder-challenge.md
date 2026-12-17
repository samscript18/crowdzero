# Centaur Builder Challenge review guide

[Challenge rules and judging criteria](https://www.centaur.io/campaigns/builder-challenge) · [10-minute quickstart](../README.md#10-minute-quickstart) · [Full feature guide](features.md) · [Operational setup](deployment.md)

## How Centaur data drives the product

Centaur is the source of the trader observations that CROWDZERO scores and compares. A source sync retrieves events, positions, trader and asset records, theses, and available signal views. CROWDZERO records coverage, computes analytics, and writes MongoDB read models so the dashboard can render the results without fetching the entire history on each request.

| Centaur v2 input                                           | CROWDZERO transformation                                                                                                                                | Where to see it                                   |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `/traders`, `/assets`, `/events`, and `/positions`         | Connect trader and asset records to calls and fixed-window outcomes. Estimate the crowd at entry and score eligible calls relative to that baseline.    | Trader profile, call list, and reputation history |
| `/positions/open` and available Centaur signal views       | Count distinct traders by direction. Compare that raw share with a reputation-weighted view and show available Centaur smart-group readings separately. | Market views and asset detail                     |
| `/positions/open` and `/assets`                            | Group open positions by theme. Add measured correlations where a configured price feed provides aligned observations.                                   | Shared risks and followed-trader exposure         |
| Historical events, outcomes, and captured signal snapshots | Use only information available at the evaluation point. Keep reconstructed comparisons separate from captured forward results.                          | Past results, calibration, and report evidence    |
| `/theses`, `/assets/:id/theses`, and lifecycle events      | Surface changes worth inspecting, including reversals, divergence, crowding, and ended theses.                                                          | Market reports and configured alerts              |

Follow the implementation from [sync and coverage](../src/lib/service.ts) through [analytics](../src/lib/engines.ts) and [materialization](../src/lib/materialized.ts). [Scoring tests](../tests/engines.test.ts) exercise contrarian rewards, retrospective weighting, left-censored history, and the exclusion of future events from past scores.

## Originality and reach

The workflow starts with a disagreement. A popular call can look different once stronger track records carry more weight. CROWDZERO lets researchers inspect which traders are behind that difference, check the positions and calls used, and see how similar signals fared. The shared-risks view adds a second question before acting on a finding: do several tickers express the same exposure?

Signed-in researchers can save evidence, organize watchlists, and check exposure across their followed traders. Reports have direct links. The [Telegram channel](https://t.me/crowdzeroalerts) is the product's shared broadcast surface. REST, MCP, and [agent adapters](../integrations/README.md) give builders access to the analytical records when the appropriate source permissions are configured. These are distribution surfaces, with no audience or usage totals claimed here.

## Features to show after the core demo

- **Personal research.** Follow a trader, add an asset or theme to a named watchlist, and open My shared risks. Show how the research list changes the exposure view.
- **Reusable evidence.** Save a report, return to it through Saved Reports, and show its evidence link or PNG card where authorized.
- **Connected tools.** Show a read-only MCP query or Telegram lookup. Open alert preferences to show how researchers choose categories, quiet hours, and available channels.
- **Operator controls.** With a separate administrator session, show source coverage, alert suppression, or the publishing preview. Use the preview to inspect the output without creating a post.

The [full feature guide](features.md) lists routes and requirements for the public site, workspace, developer interfaces, and operator tools.

## Live demo walkthrough

Use the submitted HTTPS deployment and sign in with a verified reviewer account. Pick a populated asset and a trader from the current deployment before recording. Keep the same evaluation horizon as you move between views.

1. **Show fresh source evidence.** Open `/dashboard` and show the real source update timestamp. An authorized operator can confirm per-resource coverage at `/dashboard/source-status`. A healthy web response by itself only proves the server can respond.
2. **Follow a disagreement.** Open Market views and select an asset with a visible difference between raw and reputation-weighted positioning. Point out sample counts and any missing Centaur comparison.
3. **Inspect a trader record.** Open Traders, select a trader behind the view, and inspect the calls behind the score. Show direction, timing, and a source reference where available.
4. **Check what happened next.** Open Past results. Show the benchmark, sample size, and an evaluated or unresolved outcome. Explain whether the view uses reconstructed history or captured forward evidence.
5. **Follow one finding through.** Open a market report and follow its evidence link. Save it and return to Saved Reports. If appropriate for the configured deployment, show the same asset through `GET /api/v1/consensus/:asset?window=7D` or the MCP `get_consensus` tool.

If data is awaiting an update, unavailable, or restricted, resolve coverage or authorization first. Use an approved real-data session for the live recording. The quickstart and automated tests use isolated verification paths and cannot establish production freshness.

## Recording outline

| Time      | Show                                                           |
| --------- | -------------------------------------------------------------- |
| 0:00–0:15 | The HTTPS app, latest data timestamp, and the market question  |
| 0:15–0:45 | One raw versus weighted market view and the sample behind it   |
| 0:45–1:15 | A trader's call evidence and a shared theme or risk            |
| 1:15–1:45 | A past result and the linked market report                     |
| 1:45–2:00 | Save the report or retrieve the same asset through REST or MCP |

Record with a dedicated review account and hide other accounts, admin details, and credentials. The challenge asks for a short recording on X tagging `@centaur_io`. The submission also requests the X post, live URL or repository, and API key **ID** via the organizer's submission channel. [Official submission instructions](https://www.centaur.io/campaigns/builder-challenge)

## Verification and submission evidence

| Evidence                  | Status                                                                                                                                                                                                                                                     |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source integration        | The project's December 13, 2026 development verification recorded 731 traders, 18,082 events, and 1,729 open positions. Those figures describe a historical sync, not current production counts.                                                           |
| Implementation            | The production build and 125 automated tests passed on the redesign branch. Browser checks used local services and test accounts.                                                                                                                          |
| Production demo and reach | Add the confirmed live origin and recording URL once available. A current production timestamp, populated evidence, and the recording are the evidence for the live criterion. The checked-in code alone does not establish live availability or adoption. |

For production review, check `/api/health`, `/api/health?ready=1`, sign-in, and a populated workspace on the submitted origin. Verify the recorded Centaur permission scopes for the delivery surfaces shown in the recording. [Data-use confirmation](centaur-data-permission.md) · [Runtime permission checks](final-corrections.md)
