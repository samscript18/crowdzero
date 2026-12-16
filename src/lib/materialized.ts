import { requireCentaurPermission } from "./centaur-permission";
import { archivedReport, reportIds } from "./reports";
import { database, readAlerts, readSnapshots } from "./store";
import {
  reputation,
  consensus,
  exposure,
  intelligence,
  proof,
  correlations,
} from "./engines";
import {
  WINDOWS,
  type RawData,
  type Window,
  type Analysis,
  type Reputation,
  type Snapshot,
} from "./types";

/** Persist read models so requests do not download the ingestion history from Atlas. */
export async function materialize(
  raw: RawData,
  windows: readonly Window[] = WINDOWS,
) {
  requireCentaurPermission("store");
  const db = await database();
  if (!db) return;
  const [snapshots, alerts] = await Promise.all([
    readSnapshots(),
    readAlerts(),
  ]);
  for (const window of windows) {
    const reps = reputation(raw, window),
      cons = consensus(raw, reps),
      exp = exposure(raw, reps),
      p = proof(raw, snapshots, alerts, window);
    await db
      .collection("trader_scores")
      .createIndex({ window: 1, traderId: 1 }, { unique: true });
    if (reps.length)
      await db.collection("trader_scores").bulkWrite(
        reps.map((r) => ({
          replaceOne: {
            filter: { window, traderId: r.traderId },
            replacement: { ...r, window, asOf: raw.syncedAt },
            upsert: true,
          },
        })),
      );
    const value: Analysis = {
      raw: {
        ...raw,
        assets: raw.assets.map((a) => ({
          id: a.id,
          name: a.name,
          symbol: a.symbol,
          resolvedAssetClass: a.resolvedAssetClass,
          theme: a.theme,
          logoUrl: a.logoUrl,
        })),
        traders: raw.traders.map((t) => ({
          id: t.id,
          name: t.name,
          slug: t.slug,
          avatarUrl: t.avatarUrl,
          source: t.source
            ? {
                handle: t.source.handle,
                profileUrl: t.source.profileUrl,
                audienceCount: t.source.audienceCount,
                platform: t.source.platform,
              }
            : null,
        })),
        events: [],
        positions: [],
        messages: [],
        prices: [],
        theses: [],
        baselines: [],
        traderStats: [],
      },
      window,
      reputations: reps.map((r) => ({ ...r, history: [] })),
      consensus: cons,
      exposure: exp,
      correlations: correlations(raw.prices),
      findings: intelligence(raw, reps, cons, exp, snapshots),
      proof: p.rows,
      calibration: p.calibration,
      alerts: [],
      snapshots: [],
    };
    await db
      .collection("analysis")
      .updateOne(
        { _id: window as never },
        { $set: { value } },
        { upsert: true },
      );
  }
}
export async function readMaterialized(
  window: Window,
): Promise<Analysis | null> {
  requireCentaurPermission("analyze");
  const db = await database();
  if (!db) return null;
  const doc = await db.collection<{ value: Analysis }>("analysis").findOne(
    { _id: window as never },
    {
      projection: {
        "value.raw.assets.instruments": 0,
      },
    },
  );
  if (!doc) return null;
  const [snapshots, alerts] = await Promise.all([
    db
      .collection<Snapshot>("snapshots")
      .find(
        { window },
        {
          projection: { _id: 0, baselines: 0, marks: 0, "consensus.theses": 0 },
        },
      )
      .sort({ at: -1 })
      .limit(168)
      .toArray(),
    db
      .collection<Analysis["alerts"][number]>("alerts")
      .find({}, { projection: { _id: 0, evidence: 0 } })
      .sort({ loggedAt: -1 })
      .toArray(),
  ]);
  const missingTraders = doc.value.raw.traders.filter((t) => !t.avatarUrl);
  const missingAssets = doc.value.raw.assets.filter((a) => !a.logoUrl);
  if (missingTraders.length || missingAssets.length) {
    const meta = await db
      .collection("metadata")
      .findOne({ _id: "sync" as never });
    const images = async (name: string, ids: number[], field: string) =>
      ids.length
        ? db
            .collection(name + (meta?.generation ? "_datasets" : ""))
            .find(
              {
                ...(meta?.generation ? { generation: meta.generation } : {}),
                id: { $in: ids },
              },
              { projection: { _id: 0, id: 1, [field]: 1 } },
            )
            .toArray()
        : [];
    const [traders, assets] = await Promise.all([
      images(
        "traders",
        missingTraders.map((t) => t.id),
        "avatarUrl",
      ),
      images(
        "assets",
        missingAssets.map((a) => a.id),
        "logoUrl",
      ),
    ]);
    const avatars = new Map(traders.map((t) => [t.id, t.avatarUrl])),
      logos = new Map(assets.map((a) => [a.id, a.logoUrl]));
    doc.value.raw.traders = doc.value.raw.traders.map((t) => ({
      ...t,
      avatarUrl: t.avatarUrl || avatars.get(t.id),
    }));
    doc.value.raw.assets = doc.value.raw.assets.map((a) => ({
      ...a,
      logoUrl: a.logoUrl || logos.get(a.id),
    }));
  }
  return { ...doc.value, snapshots: snapshots.reverse(), alerts };
}
export async function fullReputation(
  traderId: number,
  window: Window,
): Promise<Reputation | null> {
  requireCentaurPermission("analyze");
  const db = await database();
  if (!db) return null;
  return db
    .collection<Reputation>("trader_scores")
    .findOne(
      { traderId, window },
      { projection: { _id: 0, window: 0, asOf: 0 } },
    );
}
export async function hydrateEvidence(
  a: Analysis,
  page: string,
  detail?: string,
  loadDatabase: typeof database = database,
): Promise<Analysis> {
  requireCentaurPermission("analyze");
  const db = await loadDatabase();
  if (!db || !detail) return a;
  const meta = await db
    .collection("metadata")
    .findOne({ _id: "sync" as never });
  const collection = (name: string) =>
    db.collection(meta?.generation ? `${name}_datasets` : name);
  const generation = meta?.generation ? { generation: meta.generation } : {};
  const projection = { _id: 0, key: 0, generation: 0, expiresAt: 0 };
  if (page === "traders") {
    const t = a.raw.traders.find(
      (t) => String(t.id) === detail || t.slug === detail,
    );
    if (!t) return a;
    const [r, events, stats] = await Promise.all([
      fullReputation(t.id, a.window),
      collection("events")
        .find({ ...generation, traderId: t.id }, { projection })
        .toArray(),
      collection("traderStats")
        .find({ ...generation, traderId: t.id }, { projection })
        .toArray(),
    ]);
    const ids = events.map((e) => e.messageId).filter(Boolean);
    const messages = ids.length
      ? await collection("messages")
          .find({ ...generation, id: { $in: ids } }, { projection })
          .toArray()
      : [];
    return {
      ...a,
      reputations: a.reputations.map((x) => (x.traderId === t.id && r ? r : x)),
      raw: {
        ...a.raw,
        events: events as unknown as RawData["events"],
        messages: messages as unknown as RawData["messages"],
        traderStats: stats as unknown as RawData["traderStats"],
      },
    };
  }
  if (page === "reports") {
    const reports = await db
      .collection<Analysis["alerts"][number]>("alerts")
      .find(
        { id: { $in: reportIds(detail, a.window) } },
        { projection: { _id: 0 } },
      )
      .toArray();
    const report = archivedReport(reports, detail, a.window);
    if (report)
      return {
        ...a,
        alerts: [report, ...a.alerts.filter((x) => x.id !== report.id)],
      };
    const f = a.findings.find((f) => f.id === detail);
    if (!f?.eventId) return a;
    const event = await collection("events").findOne(
      { ...generation, id: f.eventId },
      { projection },
    );
    if (!event) return a;
    const message = event.messageId
      ? await collection("messages").findOne(
          { ...generation, id: event.messageId },
          { projection },
        )
      : null;
    return {
      ...a,
      raw: {
        ...a.raw,
        events: [event] as unknown as RawData["events"],
        messages: message ? ([message] as unknown as RawData["messages"]) : [],
      },
    };
  }
  return a;
}
