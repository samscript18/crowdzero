import test from "node:test";
import assert from "node:assert/strict";
import type { Db } from "mongodb";
import { emptyRaw, type Alert, type Analysis } from "../src/lib/types";
import { findReport } from "../src/lib/reports";
import { hydrateEvidence } from "../src/lib/materialized";
import { refreshUserNotifications } from "../src/lib/personal-notifications";

const report: Alert = {
  id: "event:1508378:7D",
  kind: "increase",
  title: "A trader added to BTC",
  summary: "The position benefits if the price rises.",
  traderIds: [1],
  severity: 40,
  at: "2026-12-16T20:00:00Z",
  eventId: 1508378,
  loggedAt: "2026-12-16T20:01:00Z",
  window: "7D",
  entryPrice: null,
  outcome: null,
  evaluatedAt: null,
};
function analysis(): Analysis {
  return {
    raw: emptyRaw(),
    window: "7D",
    reputations: [],
    consensus: [],
    exposure: [],
    correlations: [],
    findings: [],
    proof: [],
    calibration: [],
    alerts: [report],
    snapshots: [],
  };
}

test("old Telegram links resolve archived reports after live findings disappear", () => {
  const a = analysis();
  assert.equal(findReport(a, "event:1508378"), report);
  assert.equal(findReport(a, report.id), report);
  assert.equal(findReport({ ...a, window: "30D" }, "event:1508378"), report);
  assert.equal(findReport(a, "event:1508378:1D"), undefined);
  assert.equal(findReport(a, "event:999"), undefined);
  a.findings = [{ ...report, id: "event:1508378", title: "Changed live view" }];
  assert.equal(findReport(a, "event:1508378")?.title, report.title);
});

test("report hydration restores a missing archive and preserves its original evidence", async () => {
  const stored: Alert = {
    ...report,
    evidence: {
      methodVersion: "fixture",
      consensus: null,
      traders: [],
      events: [],
      messages: [],
    },
  };
  const db = {
    collection: (name: string) => ({
      findOne: async () => null,
      find: (query: { id: { $in: string[] } }) => ({
        toArray: async () => {
          assert.equal(name, "alerts");
          assert.ok(query.id.$in.includes(stored.id));
          return [stored];
        },
      }),
    }),
  } as unknown as Db;
  const a = { ...analysis(), alerts: [] };
  const result = await hydrateEvidence(
    a,
    "reports",
    "event:1508378",
    async () => db,
  );
  assert.equal(findReport(result, "event:1508378"), stored);
  assert.equal(result.alerts[0].evidence?.methodVersion, "fixture");
  assert.equal(a.alerts.length, 0);
});

test("new personal notifications use permanent report IDs while keeping notification deduplication", async () => {
  const a = analysis();
  a.findings = [{ ...report, id: "event:1508378" }];
  const notifications = new Map<string, Record<string, any>>();
  const db = {
    collection: (name: string) => ({
      createIndex: async () => "",
      find: () => ({
        limit: () => ({
          toArray: async () =>
            name === "personal_following" ? [{ id: "1" }] : [],
        }),
      }),
      findOne: async () => null,
      updateOne: async (
        query: { id: string },
        update: { $setOnInsert?: Record<string, any> },
      ) => {
        if (name === "personal_notifications" && !notifications.has(query.id))
          notifications.set(query.id, update.$setOnInsert!);
      },
    }),
  } as unknown as Db;
  for (let i = 0; i < 2; i++)
    await refreshUserNotifications(db, "alice", async () => a);
  assert.equal(notifications.size, 1);
  const notification = notifications.get("event:1508378")!;
  assert.equal(notification.userId, "alice");
  assert.equal(notification.reportId, report.id);
  assert.equal(notification.href, "/dashboard/reports/event%3A1508378%3A7D");
  assert.equal(
    findReport(
      { ...a, findings: [] },
      decodeURIComponent(notification.href.split("/").at(-1)!),
    ),
    report,
  );
});
