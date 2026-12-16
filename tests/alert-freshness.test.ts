import test from "node:test";
import assert from "node:assert/strict";
import type { Db } from "mongodb";
import { isFreshMarketUpdate } from "../src/lib/alert-freshness";
import { deliverPersonalNotifications } from "../src/lib/personal-notifications";
import { deliverAlerts } from "../src/lib/integrations";
import type { Alert } from "../src/lib/types";

test("real-time alerts require recent source and detection times, including backfills", () => {
  const now = Date.parse("2026-12-16T22:00:00Z");
  const at = (minutes: number) => new Date(now - minutes * 60_000);
  assert.equal(isFreshMarketUpdate(at(5), at(1), now), true);
  assert.equal(isFreshMarketUpdate(at(30), at(30), now), true);
  assert.equal(isFreshMarketUpdate(at(31), at(1), now), false);
  assert.equal(isFreshMarketUpdate(at(1), at(31), now), false);
  assert.equal(isFreshMarketUpdate("invalid", at(1), now), false);
  assert.equal(isFreshMarketUpdate(undefined, at(1), now), true);
  assert.equal(isFreshMarketUpdate(at(-5), at(1), now), false);
});

async function deliveryFixture(frequency: string) {
  const now = Date.now();
  const at = (minutes: number) => new Date(now - minutes * 60_000);
  const rows: Record<string, any>[] = [
    { _id: "old-queue", at: at(120), createdAt: at(120) },
    { _id: "backfill", at: at(120), createdAt: at(1) },
    {
      _id: "already-sent",
      at: at(120),
      createdAt: at(120),
      delivery_telegram: "sent",
    },
    {
      _id: "uncertain",
      at: at(120),
      createdAt: at(120),
      delivery_telegram: "unknown",
    },
    { _id: "fresh", at: at(5), createdAt: at(1) },
  ].map((row) => ({
    ...row,
    userId: "alice",
    kind: "increase",
    title: "Market update",
    summary: "Position changed.",
    href: "/dashboard/reports/event%3A1%3A7D",
    readAt: null,
  }));
  const preference = {
    userId: "alice",
    id: "default",
    telegram: true,
    frequency,
    quietStart: "00:00",
    quietEnd: "00:00",
  };
  const db = {
    collection: (name: string) => ({
      find: () => ({
        batchSize: () => ({
          async *[Symbol.asyncIterator]() {
            yield preference;
          },
        }),
        sort: () => ({ limit: () => ({ toArray: async () => rows }) }),
      }),
      findOne: async (query: Record<string, unknown>) => {
        assert.equal(query.userId, "alice");
        if (name === "termsAcceptances") return { version: "2026-12-16" };
        if (name === "telegramLinks") return { chatId: "fixture-chat" };
        throw Error(`Unexpected collection ${name}`);
      },
      updateOne: async (
        query: Record<string, any>,
        update: { $set: Record<string, unknown> },
      ) => {
        if (name !== "personal_notifications") return { modifiedCount: 1 };
        const row = rows.find((item) => item._id === query._id)!;
        if (
          query.delivery_telegram?.$exists === false &&
          row.delivery_telegram !== undefined
        )
          return { modifiedCount: 0 };
        Object.assign(row, update.$set);
        return { modifiedCount: 1 };
      },
    }),
  } as unknown as Db;
  const sent: string[] = [];
  const previousUrl = process.env.APP_URL;
  process.env.APP_URL = "https://crowdzero.example";
  try {
    const count = await deliverPersonalNotifications(
      { userId: "alice", maxAttempts: 1 },
      {
        loadDatabase: async () => db,
        loadAccount: async (id) => {
          assert.equal(id, "alice");
          return {
            id,
            name: "Alice",
            email: "alice@example.test",
            emailVerified: true,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
        },
        refreshNotifications: async (_db, id) => {
          assert.equal(id, "alice");
        },
        sendTelegram: async (chat, text) => {
          assert.equal(chat, "fixture-chat");
          sent.push(text);
        },
        sendEmail: async () => {
          throw Error("Email was not enabled");
        },
      },
    );
    return { rows, sent, count };
  } finally {
    if (previousUrl === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = previousUrl;
  }
}

test("old immediate alerts expire without using delivery slots or changing inbox history", async () => {
  const previous = process.env.PERSONAL_ALERT_DELIVERY_ENABLED;
  process.env.PERSONAL_ALERT_DELIVERY_ENABLED = "true";
  try {
    const result = await deliveryFixture("immediate");
    assert.equal(result.count, 1);
    assert.equal(result.sent.length, 1);
    assert.deepEqual(
      result.rows.map((row) => row.delivery_telegram),
      ["expired", "expired", "sent", "unknown", "sent"],
    );
    assert.ok(result.rows.every((row) => row.readAt === null));
    assert.ok(!result.sent[0].includes("Earlier update"));
  } finally {
    if (previous === undefined)
      delete process.env.PERSONAL_ALERT_DELIVERY_ENABLED;
    else process.env.PERSONAL_ALERT_DELIVERY_ENABLED = previous;
  }
});

test("daily and weekly schedules retain older updates and label delayed delivery", async () => {
  const previous = process.env.PERSONAL_ALERT_DELIVERY_ENABLED;
  process.env.PERSONAL_ALERT_DELIVERY_ENABLED = "true";
  try {
    for (const frequency of ["daily", "weekly"]) {
      const result = await deliveryFixture(frequency);
      assert.equal(result.count, 1);
      assert.equal(result.rows[0].delivery_telegram, "sent");
      assert.match(result.sent[0], /Earlier update, delivered later/);
      assert.match(result.sent[0], /Update time:/);
      assert.match(result.sent[0], /Sent:/);
    }
  } finally {
    if (previous === undefined)
      delete process.env.PERSONAL_ALERT_DELIVERY_ENABLED;
    else process.env.PERSONAL_ALERT_DELIVERY_ENABLED = previous;
  }
});

test("broadcast Telegram delivery also rejects old queued alerts and newly detected backfills", async () => {
  const keys = [
    "TELEGRAM_CHANNEL_ID",
    "X_USER_ACCESS_TOKEN",
    "X_PUBLISH_AUTH_MODE",
  ];
  const previous = keys.map((key) => process.env[key]);
  process.env.TELEGRAM_CHANNEL_ID = "fixture-channel";
  delete process.env.X_USER_ACCESS_TOKEN;
  delete process.env.X_PUBLISH_AUTH_MODE;
  try {
    const now = new Date().toISOString(),
      old = new Date(Date.now() - 2 * 3600_000).toISOString();
    const alerts = [
      { id: "old-queue", window: "7D", at: old, loggedAt: old },
      { id: "backfill", window: "7D", at: old, loggedAt: now },
    ] as Alert[];
    const db = {
      collection: () => ({
        findOne: async () => null,
        find: () => ({ toArray: async () => [] }),
      }),
    } as unknown as Db;
    // Any send or persisted delivery claim would use the real transport/store and fail the isolated test.
    const result = await deliverAlerts({
      loadDatabase: async () => db,
      loadAlerts: async () => alerts,
    });
    assert.equal(result.sent, 0);
    assert.ok(alerts.every((alert) => alert.deliveries === undefined));
  } finally {
    keys.forEach((key, index) => {
      if (previous[index] === undefined) delete process.env[key];
      else process.env[key] = previous[index];
    });
  }
});
