import { createHash } from "node:crypto";
import type { Db } from "mongodb";
import { database } from "@/lib/store";
import { requireCentaurPermission } from "@/lib/centaur-permission";
import type { SyncRuntime } from "@/lib/durable-sync";

type Step = {
  run: <T>(id: string, work: () => Promise<T>) => Promise<unknown>;
};
export async function renewSyncLease(db: Db, owner: string) {
  const result = await db
    .collection("locks")
    .updateOne(
      { name: "centaur-sync", owner },
      { $set: { expiresAt: new Date(Date.now() + 600_000) } },
    );
  if (!result.matchedCount)
    throw Error("Sync lease was lost; refusing stale writes");
}
export async function releaseSyncLease(owner: string) {
  const db = await database();
  await db?.collection("locks").deleteOne({ name: "centaur-sync", owner });
}
export function createSyncRuntime({
  step,
  runId,
  now,
  full,
  baseMetadata,
  loadDatabase = database,
}: {
  step: Step;
  runId: string;
  now: string;
  full: boolean;
  baseMetadata: Record<string, unknown>;
  loadDatabase?: typeof database;
}): SyncRuntime {
  function digest(key: string) {
    return createHash("sha256").update(key).digest("hex");
  }
  async function guarded<T>(work: (db: Db) => Promise<T>) {
    requireCentaurPermission("ingest");
    requireCentaurPermission("analyze");
    const db = await loadDatabase();
    if (!db) throw Error("MongoDB is required for durable jobs");
    await renewSyncLease(db, runId);
    return work(db);
  }
  return {
    now,
    full,
    baseMetadata,
    async data<T>(key: string, work: () => Promise<T>) {
      requireCentaurPermission("ingest");
      const hash = digest(key);
      await step.run(`data-${hash}`, () =>
        guarded(async (db) => {
          const value = await work();
          const json = JSON.stringify(value);
          if (json === undefined) throw Error("Durable sync data must be JSON");
          const chunks = Array.from(
            { length: Math.ceil(json.length / 250_000) },
            (_, i) => ({
              updateOne: {
                filter: { runId, key: hash, part: i },
                update: {
                  $set: {
                    text: json.slice(i * 250_000, (i + 1) * 250_000),
                    expiresAt: new Date(Date.now() + 7 * 86400000),
                  },
                },
                upsert: true,
              },
            }),
          );
          const collection = db.collection("background_sync_data");
          await collection.createIndex(
            { runId: 1, key: 1, part: 1 },
            { unique: true },
          );
          await collection.createIndex(
            { expiresAt: 1 },
            { expireAfterSeconds: 0 },
          );
          if (chunks.length) await collection.bulkWrite(chunks);
          await collection.deleteMany({
            runId,
            key: hash,
            part: { $gte: chunks.length },
          });
          return { parts: chunks.length };
        }),
      );
      requireCentaurPermission("analyze");
      const db = await loadDatabase();
      if (!db) throw Error("MongoDB unavailable");
      const parts = await db
        .collection("background_sync_data")
        .find({ runId, key: hash })
        .sort({ part: 1 })
        .toArray();
      if (!parts.length)
        throw Error(
          "Sync checkpoint expired or unavailable; restart the workflow",
        );
      return JSON.parse(parts.map((part) => part.text).join("")) as T;
    },
    async effect(key, work) {
      requireCentaurPermission("ingest");
      await step.run(`effect-${digest(key)}`, () =>
        guarded(async () => {
          await work();
          return { done: true };
        }),
      );
    },
  };
}
