import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseDailyPrices,
  marketMappings,
  refreshMarketHistory,
} from "../src/lib/market-data";
import { connectionStatus } from "../src/lib/connection-status";
import { themeFor } from "../src/lib/themes";
import { publishXPost } from "../src/lib/x-api";
import { consumeLocalRateLimit } from "../src/lib/rate-limit";
import { verifyTelegramSecret } from "../src/lib/security";
import { environmentIssues } from "../src/lib/env-validation";
import { parseTelegramCommand } from "../src/lib/integrations";
import { saveMarketPrices } from "../src/lib/store";
import type { Db } from "mongodb";
import { CrowdZeroClient } from "../integrations/client";
import { createCrowdZeroPlugin } from "../integrations/elizaos";
import {
  createGameTools,
  crowdzeroFunctions,
} from "../integrations/virtuals/crowdzero";
const now = Date.parse("2026-12-14T12:00:00Z");
test("price-only Mongo writes touch only the active price dataset and upsert idempotently", async () => {
  const calls: { collection: string; operation?: unknown }[] = [];
  const db = {
    collection(name: string) {
      return {
        findOne: async () => ({ generation: "active" }),
        createIndex: async () => {},
        bulkWrite: async (operations: unknown[]) => {
          calls.push(
            ...operations.map((operation) => ({ collection: name, operation })),
          );
        },
        updateOne: async () => {},
      };
    },
  } as unknown as Db;
  const points = [
    { assetId: 1, date: "2026-12-10", close: 100 },
    { assetId: 822, date: "2026-12-10", close: 50 },
  ];
  await Promise.all([
    saveMarketPrices(points, undefined, async () => db),
    saveMarketPrices(points, undefined, async () => db),
  ]);
  assert.equal(calls.length, 4);
  assert.equal(
    calls.every((call) => call.collection === "prices_datasets"),
    true,
  );
  const first = calls[0].operation as {
    replaceOne: { filter: Record<string, unknown> };
  };
  assert.deepEqual(first.replaceOne.filter, {
    generation: "active",
    key: "1:2026-12-10",
  });
});
test("price-only persistence failure leaves old rows untouched and can be retried", async () => {
  let attempts = 0;
  const db = {
    collection() {
      return {
        findOne: async () => ({ generation: "active" }),
        createIndex: async () => {},
        bulkWrite: async () => {
          attempts++;
          if (attempts === 1) throw new Error("temporary write failure");
        },
        updateOne: async () => {},
      };
    },
  } as unknown as Db;
  const write = () =>
    saveMarketPrices(
      [{ assetId: 1, date: "2026-12-10", close: 100 }],
      undefined,
      async () => db,
    );
  await assert.rejects(write(), /temporary write failure/);
  await write();
  assert.equal(attempts, 2);
});
test("local rate limiter bounds requests and resets after its window", () => {
  const store = new Map();
  assert.equal(consumeLocalRateLimit("key", 2, now, store).allowed, true);
  assert.equal(consumeLocalRateLimit("key", 2, now + 1, store).allowed, true);
  assert.equal(consumeLocalRateLimit("key", 2, now + 2, store).allowed, false);
  assert.equal(
    consumeLocalRateLimit("key", 2, now + 60_001, store).allowed,
    true,
  );
});
test("Telegram webhook secret comparison rejects missing and incorrect secrets", () => {
  assert.equal(verifyTelegramSecret("secret", "secret"), true);
  assert.equal(verifyTelegramSecret("wrong", "secret"), false);
  assert.equal(verifyTelegramSecret("", ""), false);
});
test("production environment validation checks origins and never includes values", () => {
  const issues = environmentIssues(
    {
      MONGODB_URI: "mongodb://secret-host",
      CENTAUR_API_KEY: "secret",
      ADMIN_TOKEN: "secret",
      CRON_SECRET: "secret",
      APP_URL: "http://localhost:3000",
    },
    true,
  );
  assert.deepEqual(issues, ["APP_URL must be public HTTPS in production"]);
  assert.doesNotMatch(issues.join(" "), /secret|mongodb/);
});
test("Telegram commands accept bot-addressed commands and retain arguments", () => {
  assert.deepEqual(parseTelegramCommand("/FOLLOW@CrowdZeroBot asset 1"), {
    command: "/follow",
    words: ["asset", "1"],
  });
});
test("X report-card upload attaches returned media ID to the post", async () => {
  const calls: {
    url: string;
    body?: string;
    authorization?: string;
    idempotencyKey?: string;
  }[] = [];
  const fakeFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push({
      url,
      body: String(init?.body ?? ""),
      authorization:
        new Headers(init?.headers).get("authorization") ?? undefined,
      idempotencyKey:
        new Headers(init?.headers).get("idempotency-key") ?? undefined,
    });
    if (url === "https://crowdzero.example/api/cards/report-1")
      return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
    if (url === "https://api.x.com/2/media/upload")
      return Response.json({ data: { id: "media-123" } });
    return Response.json({ data: { id: "post-456" } });
  };
  const result = await publishXPost(
    {
      fetcher: fakeFetch,
      appUrl: "https://crowdzero.example",
      userAccessToken: "oauth2-user-token",
    },
    {
      text: "Evidence report https://crowdzero.example/reports/report-1",
      cardPath: "/api/cards/report-1",
      idempotencyKey: "crowdzero-test-1",
    },
  );
  assert.deepEqual(result, { status: "sent", postId: "post-456" });
  assert.equal(calls.length, 3);
  assert.equal(calls[1].authorization, "Bearer oauth2-user-token");
  assert.equal(calls[2].authorization, "Bearer oauth2-user-token");
  assert.equal(calls[2].idempotencyKey, "crowdzero-test-1");
  assert.match(calls[1].body!, /"media":"AQID"/);
  assert.match(calls[2].body!, /"media_ids":\["media-123"\]/);
});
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
