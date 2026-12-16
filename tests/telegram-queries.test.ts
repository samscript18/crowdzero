import test from "node:test";
import assert from "node:assert/strict";
import { telegramQueryReply } from "../src/lib/telegram-queries";
import {
  telegramCommands,
  telegramHelp,
  telegramChannelUrl,
} from "../src/lib/telegram-public";
import type { runTool } from "../src/lib/integrations";
const unexpected = (async () => {
  throw Error("Should not query analytics");
}) as typeof runTool;
test("bare and invalid bot commands explain arguments without querying analytics", async () => {
  for (const words of [[], ["bad/name"], ["-1"], ["0"], ["123", "extra"]])
    assert.match(
      await telegramQueryReply("/score", words, unexpected),
      /Use \/score @username/,
    );
  assert.match(
    await telegramQueryReply("/consensus", [], unexpected),
    /Use \/consensus/,
  );
});
test("bot lookups return readable data and preserve full asset names", async () => {
  const run = (async (name, args) => {
    if (name === "get_trader_score") {
      assert.equal(args.traderId, 123);
      return {
        trader: { name: "Example Trader" },
        score: 75,
        calls: 30,
        integrity: null,
        verified: false,
      };
    }
    assert.equal(args.asset, "Bitcoin Cash");
    return {
      asset: { name: "Bitcoin Cash", symbol: "BCH" },
      consensus: { raw: 60, weighted: 65, traders: 10, longs: 6, shorts: 4 },
    };
  }) as typeof runTool;
  assert.match(
    await telegramQueryReply("/score", ["123"], run),
    /Example Trader.*\nScore: 75.0\/100/,
  );
  const reply = await telegramQueryReply(
    "/consensus",
    ["Bitcoin", "Cash"],
    run,
  );
  assert.match(reply, /Crowd long: 60.0%/);
  assert.match(reply, /Reputation-weighted long: 65.0%/);
});
test("missing records and unavailable analytics produce replies instead of silence", async () => {
  for (const message of [
    "Trader not found",
    "Asset not found",
    "Private diagnostic",
  ]) {
    const run = (async () => {
      throw Error(message);
    }) as typeof runTool;
    const reply = await telegramQueryReply(
      message === "Asset not found" ? "/consensus" : "/score",
      ["123"],
      run,
    );
    assert.ok(reply.length > 20);
    assert.ok(!reply.includes("Private diagnostic"));
  }
  const run = (async () => ({
    asset: { symbol: "BTC" },
    consensus: null,
  })) as unknown as typeof runTool;
  assert.match(
    await telegramQueryReply("/consensus", ["BTC"], run),
    /No market-view sample/,
  );
});
test("welcome help and menu expose commands and the shared broadcast feed", () => {
  assert.ok(telegramHelp.includes(telegramChannelUrl));
  for (const command of ["help", "score", "consensus"])
    assert.ok(telegramCommands.some((item) => item.command === command));
  assert.match(telegramHelp, /\/score @username/);
  assert.match(telegramHelp, /\/consensus <asset>/);
});

test("score accepts source usernames and keeps numeric IDs compatible", async () => {
  let requested: Record<string, unknown> = {};
  const run = (async (_name, args) => {
    requested = args;
    return { score: 60, calls: 2 };
  }) as typeof runTool;
  await telegramQueryReply("/score", ["@Alice"], run);
  assert.deepEqual(requested, { username: "Alice" });
  await telegramQueryReply("/score", ["123"], run);
  assert.deepEqual(requested, { traderId: 123 });
});
test("source username lookup is exact, case insensitive and rejects ambiguous handles", async () => {
  const { traderIdForUsername } = await import("../src/lib/trader-lookup");
  const traders = [
    {
      id: 1,
      name: "Display name",
      slug: "alice-profile",
      source: { handle: "@Alice" },
    },
  ];
  assert.equal(traderIdForUsername(traders, "alice"), 1);
  assert.equal(traderIdForUsername(traders, "@ALICE"), 1);
  assert.equal(traderIdForUsername(traders, "alice-profile"), 1);
  assert.throws(
    () => traderIdForUsername(traders, "Display"),
    /Trader not found/,
  );
  assert.throws(
    () => traderIdForUsername([...traders, { ...traders[0], id: 2 }], "Alice"),
    /ambiguous/,
  );
});

test("menu setup registers default and private chat scopes and enables the menu button", async () => {
  const { configureTelegramMenu } = await import("../src/lib/telegram-menu");
  const calls: { method: string; body: Record<string, unknown> }[] = [];
  const request = (async (url, options) => {
    calls.push({
      method: String(url).split("/").pop()!,
      body: JSON.parse(String(options?.body)),
    });
    return Response.json({ ok: true });
  }) as typeof fetch;
  await configureTelegramMenu("fixture-token", request);
  assert.deepEqual(
    calls.map((call) => call.method),
    ["setMyCommands", "setMyCommands", "setChatMenuButton"],
  );
  assert.deepEqual(calls[1].body.scope, { type: "all_private_chats" });
  assert.deepEqual(calls[2].body.menu_button, { type: "commands" });
});
