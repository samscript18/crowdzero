import test from "node:test";
import assert from "node:assert/strict";
import { telegramListReply } from "../src/lib/telegram-list";
import type { database } from "../src/lib/store";
import type { analyze } from "../src/lib/service";
function fixture({ enabled = true, linked = true, suspended = false } = {}) {
  const reads: { collection: string; query: Record<string, unknown> }[] = [];
  const tables: Record<string, Record<string, unknown>[]> = {
    telegramLinks: linked ? [{ chatId: "chat", userId: "alice" }] : [],
    personal_preferences: [
      {
        userId: "alice",
        id: "default",
        telegram: enabled,
        frequency: "daily",
        quietStart: "22:00",
        quietEnd: "07:00",
        timezone: "UTC",
      },
    ],
    personal_following: [
      { userId: "alice", id: "19" },
      { userId: "bob", id: "999" },
    ],
    personal_watchlists: [
      {
        userId: "alice",
        entries: [
          { type: "trader", id: "19" },
          { type: "asset", id: "1" },
          { type: "theme", id: "Energy" },
        ],
      },
    ],
    termsAcceptances: [{ userId: "alice", version: "2026-12-16" }],
    subscriptions: [
      {
        chatId: "chat",
        active: false,
        traderIds: [999],
        assetIds: [],
        themes: [],
      },
    ],
  };
  const loadDatabase = (async () => ({
    collection: (name: string) => {
      const find = (query: Record<string, unknown>) => {
        reads.push({ collection: name, query });
        return (tables[name] || []).filter((row) =>
          Object.entries(query).every(([key, value]) => row[key] === value),
        );
      };
      return {
        findOne: async (query: Record<string, unknown>) =>
          find(query)[0] || null,
        find: (query: Record<string, unknown>) => ({
          toArray: async () => find(query),
        }),
      };
    },
  })) as unknown as typeof database;
  const getAccount = (async (id: string) => {
    assert.equal(id, "alice");
    return { id, emailVerified: true, suspended };
  }) as unknown as NonNullable<
    Parameters<typeof telegramListReply>[1]
  >["getAccount"];
  const getAnalysis = (async () => ({
    raw: {
      traders: [{ id: 19, name: "Alice Trader", source: { handle: "@alice" } }],
      assets: [{ id: 1, name: "Bitcoin", symbol: "BTC" }],
    },
  })) as unknown as typeof analyze;
  return {
    reads,
    tables,
    options: {
      loadDatabase,
      getAccount,
      getAnalysis,
      canReadLabels: () => true,
      deliveryEnabled: () => true,
      now: () => new Date("2026-12-16T14:00:00Z"),
    },
  };
}
test("linked list shows current owned names and preferences rather than legacy flags", async () => {
  const f = fixture();
  const reply = await telegramListReply("chat", f.options);
  assert.match(reply, /Telegram alerts: Enabled/);
  assert.match(reply, /Schedule: Daily/);
  assert.match(reply, /Quiet hours: 22:00–07:00 \(UTC\)/);
  assert.match(reply, /Traders \(1\)\n• Alice Trader \(@alice\)/);
  assert.match(reply, /Bitcoin \(BTC\)/);
  assert.match(reply, /Themes \(1\)\n• Energy/);
  assert.ok(!reply.includes("999"));
  for (const read of f.reads.filter(
    (read) =>
      read.collection.startsWith("personal_") ||
      read.collection === "termsAcceptances",
  ))
    assert.equal(read.query.userId, "alice");
});
test("list explains paused preferences, platform delivery and quiet hours distinctly", async () => {
  const paused = fixture({ enabled: false });
  assert.match(
    await telegramListReply("chat", paused.options),
    /Telegram alerts: Paused/,
  );
  const f = fixture();
  assert.match(
    await telegramListReply("chat", {
      ...f.options,
      deliveryEnabled: () => false,
    }),
    /paused by the platform/,
  );
  assert.match(
    await telegramListReply("chat", {
      ...f.options,
      now: () => new Date("2026-12-16T23:00:00Z"),
    }),
    /in quiet hours now/,
  );
});
test("list rejects suspended accounts and respects analytics source permissions", async () => {
  const blocked = fixture({ suspended: true });
  assert.match(
    await telegramListReply("chat", blocked.options),
    /account’s alert settings are unavailable/,
  );
  assert.ok(
    !blocked.reads.some((read) => read.collection.startsWith("personal_")),
  );
  const f = fixture();
  const reply = await telegramListReply("chat", {
    ...f.options,
    canReadLabels: () => false,
    getAnalysis: (async () => {
      throw Error("must not read analytics");
    }) as typeof analyze,
  });
  assert.match(reply, /Trader #19 — name unavailable/);
  assert.ok(!reply.includes("Alice Trader"));
});
test("unlinked lists explain connection status and long lists stay within Telegram limits", async () => {
  const f = fixture({ linked: false });
  assert.match(
    await telegramListReply("chat", f.options),
    /not linked to a CROWDZERO account/,
  );
  assert.ok(!f.reads.some((read) => read.collection.startsWith("personal_")));
  const linked = fixture();
  linked.tables.personal_following = Array.from({ length: 100 }, (_, i) => ({
    userId: "alice",
    id: String(i),
  }));
  const reply = await telegramListReply("chat", linked.options);
  assert.match(reply, /and 90 more/);
  assert.ok(reply.length < 4096);
});
