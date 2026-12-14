import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseDailyPrices,
  marketMappings,
  refreshMarketHistory,
} from "../src/lib/market-data";
import { connectionStatus } from "../src/lib/connection-status";
import { themeFor } from "../src/lib/themes";
import { CrowdZeroClient } from "../integrations/client";
import { createCrowdZeroPlugin } from "../integrations/elizaos";
import {
  createGameTools,
  crowdzeroFunctions,
} from "../integrations/virtuals/crowdzero";
const now = Date.parse("2026-12-14T12:00:00Z");
test("theme mappings distinguish identical crypto and stock tickers", () => {
  assert.equal(
    themeFor({
      id: 1,
      name: "Solana",
      symbol: "SOL",
      resolvedAssetClass: "crypto",
    }),
    "Layer 1 networks",
  );
  assert.equal(
    themeFor({
      id: 2,
      name: "A stock using SOL",
      symbol: "SOL",
      resolvedAssetClass: "stocks",
    }),
    "Unclassified · stocks",
  );
  assert.equal(
    themeFor({
      id: 3,
      name: "NVIDIA",
      symbol: "NVDA",
      resolvedAssetClass: "stocks",
    }),
    "AI & semiconductors",
  );
  assert.equal(
    themeFor({
      id: 4,
      name: "Custom asset",
      symbol: "NVDA",
      resolvedAssetClass: "stocks",
      theme: "Reviewed external theme",
    }),
    "Reviewed external theme",
  );
});
const series = (symbol = "BTC/USD") => ({
  status: "ok",
  meta: { symbol, interval: "1day" },
  values: [
    { datetime: "2026-12-13", close: "100" },
    { datetime: "2026-12-14", close: "110" },
    { datetime: "2026-12-13", close: "100" },
  ],
});
test("price histories exclude incomplete current-day bars and deduplicate dates", () => {
  assert.deepEqual(parseDailyPrices(series(), 1, { symbol: "BTC/USD" }, now), [
    { assetId: 1, date: "2026-12-13", close: 100 },
  ]);
});
test("instrument mismatches and negative closes never become valid history", () => {
  assert.throws(() =>
    parseDailyPrices(series("OTHER"), 1, { symbol: "BTC/USD" }, now),
  );
  assert.throws(() =>
    parseDailyPrices(
      { ...series(), values: [{ datetime: "2026-12-13", close: "-1" }] },
      1,
      { symbol: "BTC/USD" },
      now,
    ),
  );
  assert.throws(() =>
    marketMappings('{"1":{"symbol":"BTC/USD","unexpected":true}}'),
  );
});
test("provider failures preserve previous prices and redact API keys", async () => {
  const key = process.env.TWELVE_DATA_API_KEY,
    map = process.env.MARKET_SYMBOL_MAP;
  process.env.TWELVE_DATA_API_KEY = "secret-test-token";
  process.env.MARKET_SYMBOL_MAP = '{"1":{"symbol":"BTC/USD"}}';
  try {
    const prior = [{ assetId: 1, date: "2026-12-13", close: 100 }];
    const result = await refreshMarketHistory(
      [{ id: 1, name: "Bitcoin", symbol: "BTC", resolvedAssetClass: "crypto" }],
      prior,
      async () =>
        Response.json({
          status: "error",
          code: 429,
          message: "secret-test-token",
        }),
      async () => {},
    );
    assert.deepEqual(result.prices, prior);
    assert.equal(result.errors.length, 1);
    assert.ok(!result.errors[0].includes("secret-test-token"));
  } finally {
    if (key === undefined) delete process.env.TWELVE_DATA_API_KEY;
    else process.env.TWELVE_DATA_API_KEY = key;
    if (map === undefined) delete process.env.MARKET_SYMBOL_MAP;
    else process.env.MARKET_SYMBOL_MAP = map;
  }
});
test("diagnostics report absent services without exposing credentials", () => {
  const status = connectionStatus({
    CENTAUR_API_KEY: "secret",
    APP_URL: "http://localhost:3000",
  });
  assert.equal(status.centaur, true);
  assert.equal(status.webhooks.publicHttpsUrl, false);
  assert.equal(status.publicationEnabled, false);
  assert.ok(!JSON.stringify(status).includes("secret"));
});
const reads: string[] = [];
const fetcher: typeof fetch = async (input) => {
  reads.push(String(input));
  return Response.json({
    data: { sampleSize: 5 },
    meta: { asOf: "2026-12-13T00:00:00Z" },
  });
};
test("shared agent client validates IDs and rejects invalid evidence", async () => {
  const client = new CrowdZeroClient("https://crowdzero.example", fetcher);
  assert.throws(() => client.traderScore(-1));
  await client.consensus("BTC");
  assert.ok(reads.at(-1)?.endsWith("/api/v1/consensus/BTC"));
  await assert.rejects(
    new CrowdZeroClient("https://crowdzero.example", async () =>
      Response.json({ data: {} }),
    ).consensus("BTC"),
    /invalid evidence/,
  );
});
test("elizaOS plugin exercises all four evidence actions through callbacks", async () => {
  const plugin = createCrowdZeroPlugin({
    baseUrl: "https://crowdzero.example",
    fetcher,
  });
  assert.equal(plugin.actions.length, 4);
  for (const [i, text] of [
    "Check $BTC",
    "Check trader 123",
    "exposure for traders 123,456",
    "Show 7D proof",
  ].entries()) {
    let reply = "";
    const result = await plugin.actions[i].handler(
      {},
      { content: { text } },
      {},
      {},
      async (c) => {
        reply = c.text;
      },
    );
    assert.equal(result.success, true);
    assert.ok(reply.includes("sampleSize"));
  }
  const bad = await plugin.actions[1].handler(
    {},
    { content: { text: "guess a trader" } },
    {},
    {},
  );
  assert.equal(bad.success, false);
});
test("Virtuals functions construct SDK responses and fail closed when REST fails", async () => {
  class GameFunction {
    constructor(
      public options: {
        executable: (args: Record<string, string>) => Promise<unknown>;
      },
    ) {}
  }
  class ResponseResult {
    constructor(
      public status: unknown,
      public feedback: string,
    ) {}
  }
  const tools = createGameTools(
    {
      GameFunction,
      ExecutableGameFunctionResponse: ResponseResult,
      ExecutableGameFunctionStatus: { Done: "DONE", Failed: "FAILED" },
    },
    "https://crowdzero.example",
    fetcher,
  ) as GameFunction[];
  assert.equal(tools.length, 4);
  const result = (await tools[0].options.executable({
    asset: "BTC",
  })) as ResponseResult;
  assert.equal(result.status, "DONE");
  const defs = crowdzeroFunctions(
    "https://crowdzero.example",
    async () => new Response("", { status: 503 }),
  );
  assert.equal((await defs[0].executable({ asset: "BTC" })).status, "failed");
});
