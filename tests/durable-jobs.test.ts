import { NextRequest } from "next/server";
import test from "node:test";
import assert from "node:assert/strict";
import type { Db } from "mongodb";
import { createSyncRuntime } from "../src/inngest/sync-runtime";
import {
  withDurableSync,
  syncDataStep,
  syncEffect,
  syncNow,
} from "../src/lib/durable-sync";
import { backgroundJobsEnabled } from "../src/inngest/client";
import { environmentIssues } from "../src/lib/env-validation";
import { GET as cron } from "../src/app/api/cron/route";
import { functions } from "../src/inngest/functions";
import { jobSchedule, syncIsDue } from "../src/inngest/schedule";

test("sync freshness allows five-minute updates without waiting for the old hourly gate", () => {
  const schedule = jobSchedule({});
  const now = Date.parse("2026-12-16T12:05:00Z");
  assert.equal(
    syncIsDue("2026-12-16T12:00:00Z", schedule.marketIntervalMs, now),
    true,
  );
  assert.equal(
    syncIsDue("2026-12-16T12:00:01Z", schedule.marketIntervalMs, now),
    false,
  );
  assert.equal(syncIsDue(undefined, schedule.marketIntervalMs, now), true);
  assert.equal(syncIsDue("invalid", schedule.marketIntervalMs, now), true);
});

test("cadence overrides keep cron and freshness aligned and reject uneven schedules", () => {
  assert.deepEqual(jobSchedule({}), {
    marketCron: "*/5 * * * *",
    alertCron: "* * * * *",
    marketIntervalMs: 300_000,
  });
  const schedule = jobSchedule({
    INNGEST_MARKET_REFRESH_MINUTES: "60",
    INNGEST_ALERT_CHECK_MINUTES: "5",
  });
  assert.equal(schedule.marketCron, "0 * * * *");
  assert.equal(schedule.alertCron, "*/5 * * * *");
  assert.equal(
    syncIsDue(
      "2026-12-16T12:00:00Z",
      schedule.marketIntervalMs,
      Date.parse("2026-12-16T12:05:00Z"),
    ),
    false,
  );
  for (const value of ["0", "7", "1.5", "-1", "61", "five"]) {
    assert.throws(
      () => jobSchedule({ INNGEST_ALERT_CHECK_MINUTES: value }),
      /INNGEST_ALERT_CHECK_MINUTES/,
    );
    assert.ok(
      environmentIssues({ INNGEST_MARKET_REFRESH_MINUTES: value }, false).some(
        (issue) => issue.includes("INNGEST_MARKET_REFRESH_MINUTES"),
      ),
    );
  }
});

function fixture() {
  const chunks: Record<string, unknown>[] = [];
  let lease = true;
  const db = {
    collection: (name: string) => ({
      createIndex: async () => "",
      updateOne: async () => ({ matchedCount: lease ? 1 : 0 }),
      bulkWrite: async (ops: any[]) => {
        for (const op of ops) {
          const { filter, update } = op.updateOne;
          const existing = chunks.find(
            (row) =>
              row.runId === filter.runId &&
              row.key === filter.key &&
              row.part === filter.part,
          );
          if (existing) Object.assign(existing, update.$set);
          else chunks.push({ ...filter, ...update.$set });
        }
      },
      deleteMany: async (query: any) => {
        for (let i = chunks.length - 1; i >= 0; i--)
          if (
            chunks[i].runId === query.runId &&
            chunks[i].key === query.key &&
            Number(chunks[i].part) >= query.part.$gte
          )
            chunks.splice(i, 1);
      },
      find: (query: any) => ({
        sort: () => ({
          toArray: async () =>
            chunks
              .filter(
                (row) => row.runId === query.runId && row.key === query.key,
              )
              .sort((a, b) => Number(a.part) - Number(b.part)),
        }),
      }),
    }),
  } as unknown as Db;
  const completed = new Map<string, unknown>();
  const step = {
    run: async <T>(id: string, work: () => Promise<T>) => {
      if (completed.has(id)) return completed.get(id);
      const result = await work();
      completed.set(id, result);
      return result;
    },
  };
  return {
    db,
    completed,
    chunks,
    step,
    loseLease: () => {
      lease = false;
    },
  };
}
test("durable provider results replay from MongoDB; Inngest receives only small pointers", async () => {
  const prior = process.env.CENTAUR_ALLOWED_OPERATIONS;
  process.env.CENTAUR_ALLOWED_OPERATIONS = "ingest,store,analyze";
  try {
    const f = fixture();
    let requests = 0,
      effects = 0;
    const runtime = createSyncRuntime({
      step: f.step,
      runId: "fixture-run",
      now: "2026-12-16T12:00:00Z",
      full: true,
      baseMetadata: {},
      loadDatabase: async () => f.db,
    });
    const payload = { rows: [{ id: 1, text: "x".repeat(700_000) }] };
    async function run() {
      return withDurableSync(runtime, async () => {
        assert.equal(syncNow(), "2026-12-16T12:00:00Z");
        const result = await syncDataStep("provider-page-1", async () => {
          requests++;
          return payload;
        });
        await syncEffect("save", async () => {
          effects++;
        });
        return result;
      });
    }
    assert.deepEqual(await run(), payload);
    assert.deepEqual(await run(), payload);
    assert.equal(requests, 1);
    assert.equal(effects, 1);
    assert.equal(f.chunks.length, 3);
    assert.ok(JSON.stringify([...f.completed.values()]).length < 100);
    f.loseLease();
    await assert.rejects(
      () => runtime.effect("next", async () => {}),
      /lease was lost/,
    );
  } finally {
    process.env.CENTAUR_ALLOWED_OPERATIONS = prior;
  }
});
test("failed provider steps are retried without recording a successful checkpoint", async () => {
  const prior = process.env.CENTAUR_ALLOWED_OPERATIONS;
  process.env.CENTAUR_ALLOWED_OPERATIONS = "ingest,store,analyze";
  try {
    const f = fixture();
    let attempts = 0;
    const r = createSyncRuntime({
      step: f.step,
      runId: "retry",
      now: "2026-12-16",
      full: false,
      baseMetadata: {},
      loadDatabase: async () => f.db,
    });
    await assert.rejects(
      () =>
        r.data("page", async () => {
          attempts++;
          throw Error("provider unavailable");
        }),
      /provider unavailable/,
    );
    assert.deepEqual(
      await r.data("page", async () => {
        attempts++;
        return { id: 1 };
      }),
      { id: 1 },
    );
    assert.equal(attempts, 2);
    process.env.CENTAUR_ALLOWED_OPERATIONS = "";
    await assert.rejects(
      () => r.data("page", async () => ({ id: 2 })),
      /permission/,
    );
  } finally {
    process.env.CENTAUR_ALLOWED_OPERATIONS = prior;
  }
});
test("production background jobs require explicit enablement, keys, and production scope", () => {
  const prior = { ...process.env };
  try {
    process.env.BACKGROUND_JOBS_ENABLED = "false";
    assert.equal(backgroundJobsEnabled(), false);
    process.env.BACKGROUND_JOBS_ENABLED = "true";
    Object.assign(process.env, {
      NODE_ENV: "production",
      VERCEL_ENV: "preview",
    });
    assert.equal(backgroundJobsEnabled(), false);
    process.env.VERCEL_ENV = "production";
    assert.equal(backgroundJobsEnabled(), true);
    const issues = environmentIssues(
      { BACKGROUND_JOBS_ENABLED: "true", INNGEST_DEV: "true" },
      true,
    );
    assert.ok(issues.includes("Missing INNGEST_SIGNING_KEY"));
    assert.ok(issues.includes("INNGEST_DEV must be false in production"));
    assert.equal(functions.length, 4);
  } finally {
    for (const key of Object.keys(process.env))
      if (!(key in prior)) delete process.env[key];
    Object.assign(process.env, prior);
  }
});
test("cron denies unsigned requests before scheduling or database access", async () => {
  const response = await cron(new Request("https://example.test/api/cron"));
  assert.equal(response.status, 401);
});

test("Inngest HTTP handler rejects unsigned execution requests", async () => {
  const previous = process.env.INNGEST_SIGNING_KEY;
  process.env.INNGEST_SIGNING_KEY = "signkey-test-" + "a".repeat(64);
  try {
    const { POST } = await import("../src/app/api/inngest/route");
    const response = await POST(
      new NextRequest(
        "https://example.test/api/inngest?fnId=crowdzero-sync-market-data&stepId=step",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            event: { name: "crowdzero/sync.requested", data: {} },
            steps: {},
          }),
        },
      ),
      { params: Promise.resolve({}) },
    );
    assert.ok(
      [400, 401, 403].includes(response.status),
      `Unsigned request returned ${response.status}`,
    );
  } finally {
    if (previous === undefined) delete process.env.INNGEST_SIGNING_KEY;
    else process.env.INNGEST_SIGNING_KEY = previous;
  }
});
