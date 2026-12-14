# Agent integrations

The shared production interface is the MCP Streamable HTTP endpoint `/api/mcp`. Any client supporting that transport can use all four tools. A stdio server is available through `npm run mcp`.

## elizaOS

Copy `elizaos/index.ts` and `client.ts` into the corresponding relative folders of your agent project. Add `createCrowdZeroPlugin({baseUrl: 'https://your-host'})` to its plugin list. All four evidence actions are supported. The return contract is checked against installed `@elizaos/core` 2.0.5; evidence reaches callbacks as JSON and `ActionResult.data.evidenceJson` for machine use. A hosted agent/model loop is not launched by the tests.

## Virtuals GAME

`virtuals/sdk.ts` exports `createVirtualsSdkTools(baseUrl)`, which creates all four real GAME `GameFunction` objects. Add the returned functions to a `GameWorker`. Tests execute the installed `@virtuals-protocol/game` 0.1.14 worker/function constructors and all four `execute()` paths against a controlled REST transport. Failed evidence requests produce real SDK failure responses. Platform registration and a hosted model loop still require your account and credentials; no agent is published by these tests.

`virtuals/crowdzero.ts` also offers transport definitions and a constructor-injection factory for consuming projects that own their SDK dependency. Both entry points use the same validated client.

## TauricResearch and other Python agents

Use the REST endpoints with `requests.get(base_url + '/api/v1/consensus/BTC', timeout=15).json()` or an MCP client. Treat insufficient history as insufficient evidence, never as a positive signal.

No adapter places orders. The calling agent controls its own trading decisions.
