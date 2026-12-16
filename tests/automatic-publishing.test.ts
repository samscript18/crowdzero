import test from "node:test";
import assert from "node:assert/strict";
import type { Db } from "mongodb";
import type { Alert } from "../src/lib/types";
import { deliverAlerts, publishAlerts } from "../src/lib/integrations";

test("platform publishing sends eligible X alerts automatically without administrator approval", async () => {
  const original = {
    token: process.env.X_USER_ACCESS_TOKEN,
    approval: process.env.PUBLICATION_APPROVAL_REQUIRED,
    channel: process.env.TELEGRAM_CHANNEL_ID,
  };
  process.env.X_USER_ACCESS_TOKEN = "isolated-publishing-token";
  process.env.PUBLICATION_APPROVAL_REQUIRED = "true";
  delete process.env.TELEGRAM_CHANNEL_ID;
  try {
    const sent: string[] = [];
    const db = {
      collection: (name: string) => ({
        find: () => ({ toArray: async () => [] }),
        findOne: async (query: Record<string, unknown>) => {
          if (name === "platformIntegrations") return null;
          assert.equal(name, "alertControls");
          assert.equal(query.suppressed, true);
          assert.ok(!("approvedAt" in query));
          return query.alertId === "suppressed" ? { suppressed: true } : null;
        },
      }),
    } as unknown as Db;
    const now = new Date().toISOString();
    const alerts = [
      { id: "fresh", kind: "divergence", window: "7D", loggedAt: now },
      { id: "suppressed", kind: "divergence", window: "7D", loggedAt: now },
      {
        id: "stale",
        kind: "divergence",
        window: "7D",
        loggedAt: "2000-01-01T00:00:00Z",
      },
      { id: "other-window", kind: "divergence", window: "1D", loggedAt: now },
    ] as Alert[];
    const result = await deliverAlerts({
      loadDatabase: async () => db,
      loadAlerts: async () => alerts,
      sendX: async (_db, alert) => {
        sent.push(alert.id);
        return { status: "sent", postId: "fixture-post" };
      },
    });
    assert.deepEqual(sent, ["fresh"]);
    assert.equal(result.sent, 1);
  } finally {
    for (const [key, value] of Object.entries({
      X_USER_ACCESS_TOKEN: original.token,
      PUBLICATION_APPROVAL_REQUIRED: original.approval,
      TELEGRAM_CHANNEL_ID: original.channel,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
test("automatic publication retains the platform enablement gate", async () => {
  const previous = process.env.PUBLISH_ALERTS;
  process.env.PUBLISH_ALERTS = "false";
  try {
    assert.deepEqual(await publishAlerts(), { enabled: false, sent: 0 });
  } finally {
    if (previous === undefined) delete process.env.PUBLISH_ALERTS;
    else process.env.PUBLISH_ALERTS = previous;
  }
});

test("background publishing stops starting sends at its attempt and time budget", async () => {
  const prior = {
    token: process.env.X_USER_ACCESS_TOKEN,
    channel: process.env.TELEGRAM_CHANNEL_ID,
  };
  process.env.X_USER_ACCESS_TOKEN = "fixture-only";
  delete process.env.TELEGRAM_CHANNEL_ID;
  try {
    const db = {
      collection: (name: string) => ({
        find: () => ({ toArray: async () => [] }),
        findOne: async () => null,
      }),
    } as unknown as Db;
    const alerts = Array.from({ length: 8 }, (_, i) => ({
      id: `batch-${i}`,
      kind: "divergence",
      window: "7D",
      loggedAt: new Date().toISOString(),
    })) as Alert[];
    let calls = 0;
    const dependencies = {
      loadDatabase: async () => db,
      loadAlerts: async () => alerts,
      sendX: async () => {
        calls++;
        return { status: "sent" as const, postId: "test" };
      },
    };
    const result = await deliverAlerts({
      ...dependencies,
      maxAttempts: 4,
      deadline: Date.now() + 60000,
    });
    assert.equal(calls, 4);
    assert.equal(result.sent, 4);
    calls = 0;
    await deliverAlerts({
      ...dependencies,
      maxAttempts: 4,
      deadline: Date.now() - 1,
    });
    assert.equal(calls, 0);
  } finally {
    if (prior.token === undefined) delete process.env.X_USER_ACCESS_TOKEN;
    else process.env.X_USER_ACCESS_TOKEN = prior.token;
    if (prior.channel === undefined) delete process.env.TELEGRAM_CHANNEL_ID;
    else process.env.TELEGRAM_CHANNEL_ID = prior.channel;
  }
});

test("completed X records do not consume a bounded batch and starve later alerts", async () => {
  const previous = process.env.X_USER_ACCESS_TOKEN;
  process.env.X_USER_ACCESS_TOKEN = "fixture-only";
  const channel = process.env.TELEGRAM_CHANNEL_ID;
  delete process.env.TELEGRAM_CHANNEL_ID;
  try {
    const db = {
      collection: (name: string) => ({
        find: () => ({ toArray: async () => [] }),
        findOne: async (q: any) =>
          name === "x_publications" && q.alertId === "already-sent"
            ? { status: "sent" }
            : null,
      }),
    } as unknown as Db;
    const alerts = ["already-sent", "new-alert"].map((id) => ({
      id,
      kind: "divergence",
      window: "7D",
      loggedAt: new Date().toISOString(),
    })) as Alert[];
    const calls: string[] = [];
    await deliverAlerts({
      loadDatabase: async () => db,
      loadAlerts: async () => alerts,
      maxAttempts: 1,
      sendX: async (_db, a) => {
        calls.push(a.id);
        return { status: "sent", postId: "fixture" };
      },
    });
    assert.deepEqual(calls, ["new-alert"]);
  } finally {
    if (previous === undefined) delete process.env.X_USER_ACCESS_TOKEN;
    else process.env.X_USER_ACCESS_TOKEN = previous;
    if (channel === undefined) delete process.env.TELEGRAM_CHANNEL_ID;
    else process.env.TELEGRAM_CHANNEL_ID = channel;
  }
});
