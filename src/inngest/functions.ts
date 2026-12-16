import { inngest, backgroundJobsEnabled } from "./client";
import { createSyncRuntime, releaseSyncLease } from "./sync-runtime";
import { database } from "@/lib/store";
import { runDurableSync } from "@/lib/service";
import { requireCentaurPermission } from "@/lib/centaur-permission";
import { publishAlerts } from "@/lib/integrations";
import { deliverPersonalNotifications } from "@/lib/personal-notifications";
import { jobSchedule, syncIsDue } from "./schedule";

const schedule = jobSchedule(process.env);

export const syncMarketData = inngest.createFunction(
  {
    id: "sync-market-data",
    triggers: [
      { cron: schedule.marketCron },
      { event: "crowdzero/sync.requested" },
    ],
    singleton: { mode: "skip" },
    retries: 4,
    timeouts: { finish: "1h" },
    onFailure: async ({ event }) => {
      await releaseSyncLease(event.data.run_id);
    },
  },
  async ({ step, runId, event }) => {
    if (!backgroundJobsEnabled()) return { enabled: false };
    const start = await step.run("begin-sync", async () => {
      if (process.env.CENTAUR_SYNC_AUTHORIZED !== "true")
        throw Error("Scheduled sync is not authorized");
      requireCentaurPermission("ingest");
      requireCentaurPermission("analyze");
      const db = await database();
      if (!db) throw Error("MongoDB is required");
      const meta = await db
        .collection("metadata")
        .findOne({ _id: "sync" as never });
      const state = await db
        .collection("background_jobs")
        .findOne({ name: "sync" });
      const queued = await db
        .collection("webhooks")
        .findOne({ status: "queued" });
      const due = syncIsDue(meta?.syncedAt, schedule.marketIntervalMs);
      if (
        !queued &&
        !due &&
        !("force" in event.data && event.data.force === true)
      )
        return null;
      await db.collection("locks").createIndex({ name: 1 }, { unique: true });
      const lease = await db.collection("locks").findOneAndUpdate(
        {
          name: "centaur-sync",
          $or: [
            { owner: runId },
            { expiresAt: { $lt: new Date() } },
            { expiresAt: { $exists: false } },
          ],
        },
        { $set: { owner: runId, expiresAt: new Date(Date.now() + 600_000) } },
        { upsert: true, returnDocument: "after" },
      );
      if (!lease) throw Error("A synchronization is already running");
      return {
        now: new Date().toISOString(),
        full:
          ("full" in event.data && event.data.full === true) ||
          !state?.lastFullAt ||
          Date.now() - new Date(state.lastFullAt).getTime() > 86400000,
        baseMetadata: meta
          ? {
              generation: meta.generation,
              syncedAt: meta.syncedAt,
              historyStart: meta.historyStart,
              coverage: meta.coverage,
            }
          : {},
      };
    });
    if (!start) return { enabled: true, skipped: true };
    await runDurableSync(createSyncRuntime({ step, runId, ...start }));
    await step.run("finish-sync", async () => {
      requireCentaurPermission("ingest");
      const db = await database();
      if (!db) throw Error("MongoDB unavailable");
      const committed = await db
        .collection("metadata")
        .findOne({ _id: "sync" as never });
      const essential = [
        "traders",
        "assets",
        "events",
        "positions",
        "openPositions",
      ];
      const complete = essential.every((resource) =>
        committed?.coverage?.some(
          (c: { resource: string; complete: boolean }) =>
            c.resource === resource && c.complete,
        ),
      );
      if (complete)
        await db
          .collection("webhooks")
          .updateMany(
            { status: "queued", receivedAt: { $lte: new Date(start.now) } },
            { $set: { status: "processed", processedAt: new Date() } },
          );
      await db.collection("background_jobs").updateOne(
        { name: "sync" },
        {
          $set: {
            lastSyncAt: new Date(start.now),
            ...(start.full && complete
              ? { lastFullAt: new Date(start.now) }
              : {}),
            complete,
          },
        },
        { upsert: true },
      );
      await releaseSyncLease(runId);
      return { complete };
    });
    await step.sendEvent("schedule-deliveries", [
      { name: "crowdzero/personal.scan", data: {} },
      { name: "crowdzero/publishing.requested", data: {} },
    ]);
    return { syncedAt: start.now };
  },
);

export const publishMarketUpdates = inngest.createFunction(
  {
    id: "publish-market-updates",
    triggers: [
      { cron: schedule.alertCron },
      { event: "crowdzero/publishing.requested" },
    ],
    singleton: { mode: "skip" },
    retries: 3,
  },
  async ({ step }) => {
    if (!backgroundJobsEnabled()) return { enabled: false };
    return step.run("publish-bounded-batch", () =>
      publishAlerts({ maxAttempts: 4, deadline: Date.now() + 120000 }),
    );
  },
);

export const scanPersonalNotifications = inngest.createFunction(
  {
    id: "scan-personal-notifications",
    triggers: [
      { cron: schedule.alertCron },
      { event: "crowdzero/personal.scan" },
    ],
    singleton: { mode: "skip" },
    retries: 3,
  },
  async ({ step }) => {
    if (
      !backgroundJobsEnabled() ||
      process.env.PERSONAL_ALERT_DELIVERY_ENABLED !== "true"
    )
      return { enabled: false };
    // Page preferences in MongoDB; never send email addresses, titles or notification content to Inngest.
    let cursor: string | undefined;
    for (let page = 0; page < 100; page++) {
      const ids = await step.run(`preferences-${page}`, async () => {
        requireCentaurPermission("publish");
        const db = await database();
        if (!db) throw Error("MongoDB unavailable");
        return (
          await db
            .collection("personal_preferences")
            .find(
              { id: "default", ...(cursor ? { userId: { $gt: cursor } } : {}) },
              { projection: { _id: 0, userId: 1 } },
            )
            .sort({ userId: 1 })
            .limit(100)
            .toArray()
        ).map((p) => String(p.userId));
      });
      if (!ids.length) return { enabled: true };
      await step.sendEvent(
        `notify-users-${page}`,
        ids.map((userId) => ({
          name: "crowdzero/personal.deliver",
          data: { userId },
        })),
      );
      cursor = ids.at(-1);
      if (ids.length < 100) return { enabled: true };
    }
    throw Error(
      "Personal preference scan exceeds 10,000 users; partition the scan before increasing capacity",
    );
  },
);
export const deliverUserNotifications = inngest.createFunction(
  {
    id: "deliver-user-notifications",
    triggers: { event: "crowdzero/personal.deliver" },
    singleton: { mode: "skip", key: "event.data.userId" },
    concurrency: { limit: 2 },
    retries: 3,
  },
  async ({ event, step }) => {
    if (!backgroundJobsEnabled()) return { enabled: false };
    const userId = event.data.userId;
    if (typeof userId !== "string" || userId.length > 200)
      throw Error("Invalid user identifier");
    return step.run("deliver-bounded-user-batch", () =>
      deliverPersonalNotifications({
        userId,
        maxAttempts: 4,
        deadline: Date.now() + 120000,
      }),
    );
  },
);
export const functions = [
  syncMarketData,
  publishMarketUpdates,
  scanPersonalNotifications,
  deliverUserNotifications,
];
