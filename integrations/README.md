# Agent integrations

The shared production interface is the MCP Streamable HTTP endpoint `/api/mcp`. Any client supporting that transport can use all four tools. A stdio server is available through `npm run mcp`.

## elizaOS

Copy `elizaos/index.ts` into an elizaOS agent project, import `createCrowdZeroPlugin`, and add `createCrowdZeroPlugin({baseUrl: 'https://your-host'})` to the character's plugin list. The adapter follows the action interface and returns evidence through its callback. Pin your agent's @elizaos/core version and check the action interface in that project before deployment; this repository does not install or execute a full elizaOS runtime.

## Virtuals GAME

`virtuals/crowdzero.ts` exports the function definition and executable for `crowdzero_consensus`. Bind its argument definition and executable to your installed GAME SDK custom-function runner. Supply your deployed CROWDZERO URL. Platform credentials and agent registration are external setup; no agent has been published by this repository.

## TauricResearch and other Python agents

Use the REST endpoints with `requests.get(base_url + '/api/v1/consensus/BTC', timeout=15).json()` or an MCP client. Treat insufficient history as insufficient evidence, never as a positive signal.

No adapter places orders. The calling agent controls its own trading decisions.
