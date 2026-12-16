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
