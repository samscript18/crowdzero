import { requireCentaurPermission } from "./centaur-permission";
import { MongoClient, type Db } from "mongodb";
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import {
  emptyRaw,
  type RawData,
  type Snapshot,
  type Alert,
  type PricePoint,
} from "./types";

const mongoGlobal = globalThis as typeof globalThis & {
  crowdzeroMongo?: Promise<MongoClient>;
};
export async function closeDatabase() {
  const connection = mongoGlobal.crowdzeroMongo;
  mongoGlobal.crowdzeroMongo = undefined;
  if (connection) await (await connection).close();
}
export async function database(): Promise<Db | null> {
  if (!process.env.MONGODB_URI) {
    if (process.env.NODE_ENV === "production")
      throw new Error("MONGODB_URI is required in production");
    return null;
  }
  mongoGlobal.crowdzeroMongo ??= new MongoClient(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 8000,
    maxPoolSize: 10,
    compressors: ["zlib"],
    zlibCompressionLevel: 6,
    socketTimeoutMS: 60000,
  })
    .connect()
    .catch((e) => {
      mongoGlobal.crowdzeroMongo = undefined;
      throw e;
    });
  return (await mongoGlobal.crowdzeroMongo).db(
    process.env.MONGODB_DB || "crowdzero",
  );
}
const dir = path.join(process.cwd(), "data");
type State = { raw: RawData; snapshots: Snapshot[]; alerts: Alert[] };
async function local(): Promise<State> {
  try {
    return JSON.parse(await readFile(path.join(dir, "state.json"), "utf8"));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT")
      return { raw: emptyRaw(), snapshots: [], alerts: [] };
    throw e;
  }
}
let writes = Promise.resolve();
async function updateLocal(fn: (s: State) => void) {
  writes = writes
    .catch(() => {})
    .then(async () => {
      const s = await local();
      fn(s);
      await mkdir(dir, { recursive: true });
      const tmp = path.join(dir, "state.tmp.json");
      await writeFile(tmp, JSON.stringify(s));
      await rename(tmp, path.join(dir, "state.json"));
    });
  await writes;
}
export async function readRaw(
  analyticsOnly = false,
  pinnedMetadata?: Record<string, unknown>,
): Promise<RawData> {
  requireCentaurPermission("analyze");
  const db = await database();
  if (!db) return (await local()).raw;
  const meta = pinnedMetadata
    ? (pinnedMetadata as {
        generation?: string;
        syncedAt?: string;
        historyStart?: string;
        coverage?: RawData["coverage"];
      })
    : await db.collection("metadata").findOne({ _id: "sync" as never });
  const raw = emptyRaw();
  if (!meta) return raw;
  await Promise.all(
    (
      [
        "traders",
        "assets",
        "events",
        "positions",
        "openPositions",
        "theses",
        "messages",
        "traderStats",
        "baselines",
        "prices",
      ] as const
    ).map(async (k) => {
      if (analyticsOnly && k === "traderStats") return;
      const projection: Record<string, 0> = {
        _id: 0,
        key: 0,
        generation: 0,
        expiresAt: 0,
      };
      if (analyticsOnly && k === "messages") {
        projection["source.preview.text"] = 0;
        projection["source.preview.attachments"] = 0;
        projection["source.identity"] = 0;
      }
      if (analyticsOnly && k === "assets") {
        projection.instruments = 0;
        projection.logoUrl = 0;
      }
      const rows = await db
        .collection(meta.generation ? `${k}_datasets` : k)
        .find(meta.generation ? { generation: meta.generation } : {}, {
          projection,
        })
        .toArray();
      (raw[k] as unknown[]) = rows;
    }),
  );
  return {
    ...raw,
    syncedAt: meta?.syncedAt ?? null,
    historyStart: meta?.historyStart ?? null,
    coverage: meta?.coverage ?? [],
  };
}
export async function saveRaw(raw: RawData) {
  requireCentaurPermission("store");
  const db = await database();
  if (!db)
    return updateLocal((s) => {
      s.raw = raw;
    });
  const generation = crypto.randomUUID();
  for (const k of [
    "traders",
    "assets",
    "events",
    "positions",
    "openPositions",
    "theses",
    "messages",
    "traderStats",
    "baselines",
    "prices",
  ] as const) {
    const col = db.collection(`${k}_datasets`);
    await col.createIndex({ generation: 1, key: 1 }, { unique: true });
    if (["events", "positions", "openPositions", "traderStats"].includes(k))
      await col.createIndex({ generation: 1, traderId: 1 });
    if (["messages", "events"].includes(k))
      await col.createIndex({ generation: 1, id: 1 });
    await col.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    const rows = raw[k] as unknown as Record<string, unknown>[];
    if (rows.length)
      await col.bulkWrite(
        rows.map((r) => ({
          replaceOne: {
            filter: {
              generation,
              key: String(
                r.id ?? r.traderId ?? r.name ?? `${r.assetId}:${r.date}`,
              ),
            },
            replacement: {
              ...r,
              key: String(
                r.id ?? r.traderId ?? r.name ?? `${r.assetId}:${r.date}`,
              ),
              generation,
            },
            upsert: true,
          },
        })),
      );
  }
  await db.collection("metadata").updateOne(
    { _id: "sync" as never },
    {
      $set: {
        generation,
        syncedAt: raw.syncedAt,
        historyStart: raw.historyStart,
        coverage: raw.coverage,
      },
    },
    { upsert: true },
  );
  // Commit the metadata pointer only after all resource writes complete. Keep the
  // preceding generation readable for in-flight requests before TTL cleanup.
  for (const k of [
    "traders",
    "assets",
    "events",
    "positions",
    "openPositions",
    "theses",
    "messages",
    "traderStats",
    "baselines",
    "prices",
  ])
    await db
      .collection(`${k}_datasets`)
      .updateMany(
        { generation: { $ne: generation }, expiresAt: { $exists: false } },
        { $set: { expiresAt: new Date(Date.now() + 3600000) } },
      );
}
/** Persist price refreshes without cloning every Centaur dataset generation. */
export async function saveMarketPrices(
  prices: PricePoint[],
  coverage?: RawData["coverage"],
  getDatabase: () => Promise<Db | null> = database,
) {
  requireCentaurPermission("store");
  const db = await getDatabase();
  if (!db)
    return updateLocal((state) => {
      const rows = new Map(
        state.raw.prices.map((p) => [`${p.assetId}:${p.date}`, p]),
      );
      for (const p of prices) rows.set(`${p.assetId}:${p.date}`, p);
      state.raw.prices = [...rows.values()];
      if (coverage) state.raw.coverage = coverage;
    });
  const meta = await db
    .collection("metadata")
    .findOne({ _id: "sync" as never });
  const generation = meta?.generation;
  const col = db.collection(generation ? "prices_datasets" : "prices");
  if (generation) {
    await col.createIndex({ generation: 1, key: 1 }, { unique: true });
    if (prices.length)
      await col.bulkWrite(
        prices.map((p) => {
          const key = `${p.assetId}:${p.date}`;
          return {
            replaceOne: {
              filter: { generation, key },
              replacement: { ...p, generation, key },
              upsert: true,
            },
          };
        }),
      );
  } else if (prices.length) {
    await col.createIndex({ assetId: 1, date: 1 }, { unique: true });
    await col.bulkWrite(
      prices.map((p) => ({
        replaceOne: {
          filter: { assetId: p.assetId, date: p.date },
          replacement: p,
          upsert: true,
        },
      })),
    );
  }
  if (coverage && meta)
    await db
      .collection("metadata")
      .updateOne(
        generation
          ? { _id: "sync" as never, generation }
          : { _id: "sync" as never },
        { $set: { coverage } },
      );
}
export async function readSnapshots(): Promise<Snapshot[]> {
  requireCentaurPermission("analyze");
  const db = await database();
  return db
    ? await db
        .collection<Snapshot>("snapshots")
        .find({}, { projection: { _id: 0 } })
        .sort({ at: 1 })
        .toArray()
    : (await local()).snapshots;
}
export async function saveSnapshot(s: Snapshot) {
  requireCentaurPermission("store");
  const db = await database();
  if (!db)
    return updateLocal((state) => {
      if (!state.snapshots.some((x) => x.id === s.id)) state.snapshots.push(s);
    });
  await db.collection("snapshots").createIndex({ id: 1 }, { unique: true });
  await db
    .collection("snapshots")
    .updateOne({ id: s.id }, { $setOnInsert: s }, { upsert: true });
}
export async function readAlerts(): Promise<Alert[]> {
  requireCentaurPermission("analyze");
  const db = await database();
  return db
    ? await db
        .collection<Alert>("alerts")
        .find({}, { projection: { _id: 0 } })
        .sort({ loggedAt: -1 })
        .toArray()
    : (await local()).alerts;
}
export async function saveAlert(a: Alert, insertOnly = false) {
  requireCentaurPermission("store");
  const db = await database();
  if (!db)
    return updateLocal((s) => {
      const i = s.alerts.findIndex((x) => x.id === a.id);
      if (i < 0) s.alerts.unshift(a);
      else if (!insertOnly) s.alerts[i] = a;
    });
  await db.collection("alerts").createIndex({ id: 1 }, { unique: true });
  await db
    .collection("alerts")
    .updateOne({ id: a.id }, insertOnly ? { $setOnInsert: a } : { $set: a }, {
      upsert: true,
    });
}
export async function insertAlerts(alerts: Alert[]) {
  requireCentaurPermission("store");
  const db = await database();
  if (!db)
    return updateLocal((s) => {
      const ids = new Set(s.alerts.map((a) => a.id));
      s.alerts.unshift(...alerts.filter((a) => !ids.has(a.id)));
    });
  if (!alerts.length) return;
  await db.collection("alerts").createIndex({ id: 1 }, { unique: true });
  await db.collection("alerts").bulkWrite(
    alerts.map((a) => ({
      updateOne: {
        filter: { id: a.id },
        update: { $setOnInsert: a },
        upsert: true,
      },
    })),
  );
}
export async function claimWebhook(id: string, payload: unknown) {
  requireCentaurPermission("ingest");
  const db = await database();
  if (!db) {
    await mkdir(dir, { recursive: true });
    try {
      await writeFile(
        path.join(dir, `webhook-${id.replace(/[^a-zA-Z0-9-]/g, "")}.json`),
        JSON.stringify(payload),
        { flag: "wx" },
      );
      return true;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "EEXIST") return false;
      throw e;
    }
  }
  await db.collection("webhooks").createIndex({ eventId: 1 }, { unique: true });
  try {
    await db.collection("webhooks").insertOne({
      eventId: id,
      payload,
      status: "queued",
      receivedAt: new Date(),
    });
    return true;
  } catch (e) {
    if ((e as { code: number }).code === 11000) return false;
    throw e;
  }
}
export async function claimTelegramUpdate(updateId: number) {
  const db = await database();
  if (!db)
    throw new Error("MongoDB is required for Telegram update deduplication");
  await db
    .collection("telegram_updates")
    .createIndex({ updateId: 1 }, { unique: true });
  try {
    await db.collection("telegram_updates").insertOne({
      updateId,
      status: "processing",
      receivedAt: new Date(),
    });
    return true;
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return false;
    throw e;
  }
}
export async function finishTelegramUpdate(
  updateId: number,
  status: "processed" | "failed",
) {
  const db = await database();
  if (!db) throw new Error("MongoDB is required for Telegram update tracking");
  await db
    .collection("telegram_updates")
    .updateOne({ updateId }, { $set: { status, finishedAt: new Date() } });
}
export async function acquireLock(name: string, seconds = 600) {
  const db = await database();
  if (!db) return async () => {};
  const owner = crypto.randomUUID();
  await db.collection("locks").createIndex({ name: 1 }, { unique: true });
  try {
    const r = await db.collection("locks").findOneAndUpdate(
      {
        name,
        $or: [
          { expiresAt: { $lt: new Date() } },
          { expiresAt: { $exists: false } },
        ],
      },
      { $set: { owner, expiresAt: new Date(Date.now() + seconds * 1000) } },
      { upsert: true, returnDocument: "after" },
    );
    if (!r) throw new Error("Job already running");
  } catch (e) {
    if ((e as { code: number }).code === 11000)
      throw new Error("Job already running");
    throw e;
  }
  return async () => {
    await db.collection("locks").deleteOne({ name, owner });
  };
}
