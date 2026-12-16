import {
  durableSync,
  syncNow,
  syncEffect,
  type SyncRuntime,
  withDurableSync,
} from "./durable-sync";
import { requireCentaurPermission } from "./centaur-permission";
import {
  readRaw,
  readSnapshots,
  readAlerts,
  saveRaw,
  saveSnapshot,
  saveAlert,
  insertAlerts,
  acquireLock,
} from "./store";
import {
  pages,
  centaur,
  optionalFeed,
  resetRequestBudget,
  mergeRows,
} from "./centaur";
import {
  reputation,
  consensus,
  exposure,
  intelligence,
  proof,
  correlations,
} from "./engines";
import {
  DAY,
  WINDOWS,
  type Window,
  type Analysis,
  type RawData,
  type Trader,
  type Asset,
  type TradeEvent,
  type Position,
  type Thesis,
  type SourceMessage,
  type TraderStats,
  type PricePoint,
  type Snapshot,
  type Alert,
} from "./types";
import { materialize, readMaterialized } from "./materialized";
import { cachedMarketHistory } from "./market-cache";

const serviceGlobal = globalThis as typeof globalThis & {
  crowdzeroAnalyses?: Map<Window, { at: number; value: Analysis }>;
  crowdzeroPending?: Map<Window, Promise<Analysis>>;
  crowdzeroRaw?: Promise<RawData>;
};
const cache = (serviceGlobal.crowdzeroAnalyses ??= new Map()),
  pending = (serviceGlobal.crowdzeroPending ??= new Map());
export function invalidate() {
  cache.clear();
  serviceGlobal.crowdzeroRaw = undefined;
}
export async function analyze(window: Window = "7D"): Promise<Analysis> {
  requireCentaurPermission("analyze");
  const cached = cache.get(window);
  if (cached && Date.now() - cached.at < 60000) return cached.value;
  const existing = pending.get(window);
  if (existing) return existing;
  const task = buildAnalysis(window)
    .then((value) => {
      cache.set(window, { at: Date.now(), value });
      return value;
    })
    .finally(() => pending.delete(window));
  pending.set(window, task);
  return task;
}
async function buildAnalysis(window: Window): Promise<Analysis> {
  const stored = await readMaterialized(window);
  if (stored) return stored;
  serviceGlobal.crowdzeroRaw ??= readRaw().catch((e) => {
    serviceGlobal.crowdzeroRaw = undefined;
    throw e;
  });
  const [raw, snapshots, alerts] = await Promise.all([
    serviceGlobal.crowdzeroRaw,
    readSnapshots(),
    readAlerts(),
  ]);
  const reputations = reputation(raw, window),
    cons = consensus(raw, reputations),
    exp = exposure(raw, reputations),
    p = proof(raw, snapshots, alerts, window);
  const value: Analysis = {
    raw,
    window,
    reputations,
    consensus: cons,
    exposure: exp,
    correlations: correlations(raw.prices),
    findings: intelligence(raw, reputations, cons, exp, snapshots),
    proof: p.rows,
    calibration: p.calibration,
    alerts,
    snapshots,
  };
  return value;
}
let syncing: Promise<RawData> | undefined;
export function syncData(full = false) {
  requireCentaurPermission("ingest");
  if (syncing) return syncing;
  syncing = runSync(full).finally(() => {
    syncing = undefined;
  });
  return syncing;
}
export async function runDurableSync(runtime: SyncRuntime) {
  requireCentaurPermission("ingest");
  return withDurableSync(runtime, () => runSync(runtime.full));
}
async function runSync(full: boolean) {
  // The durable workflow owns and renews the same cross-process sync lease.
  const unlock = durableSync()
    ? async () => {}
    : await acquireLock("centaur-sync", 3600);
  try {
    resetRequestBudget();
    const old = await readRaw(false, durableSync()?.baseMetadata),
      now = syncNow(),
      historyStart =
        old.historyStart ?? new Date(Date.parse(now) - 90 * DAY).toISOString();
    const raw: RawData = { ...old, historyStart, coverage: [] };
    const attempt = async <T>(
      resource: string,
      fn: () => Promise<T>,
      apply: (v: T) => void,
    ) => {
      try {
        apply(await fn());
      } catch (e) {
        // A failed durable provider step must retry, not become a completed partial sync.
        if (durableSync()) throw e;
        raw.coverage.push({
          resource,
          complete: false,
          rows: 0,
          error: e instanceof Error ? e.message : "Sync failed",
        });
      }
    };
    await attempt(
      "traders",
      () => pages<Trader>("/traders", {}, 30),
      (p) => {
        raw.traders = p.complete ? p.rows : mergeRows(old.traders, p.rows);
        raw.coverage.push({
          resource: "traders",
          complete: p.complete,
          rows: p.rows.length,
        });
      },
    );
    await attempt(
      "assets",
      () => pages<Asset>("/assets", {}, 30),
      (p) => {
        raw.assets = p.complete ? p.rows : mergeRows(old.assets, p.rows);
        raw.coverage.push({
          resource: "assets",
          complete: p.complete,
          rows: p.rows.length,
        });
      },
    );
    // Reconcile complete 90-day history on each full run. The default is incremental once backfill is complete.
    const previousComplete = old.coverage.find(
      (c) => c.resource === "events",
    )?.complete;
    const start =
      full || !previousComplete
        ? historyStart
        : new Date(
            Date.parse(old.syncedAt ?? historyStart) - 3 * DAY,
          ).toISOString();
    await attempt(
      "events",
      () =>
        pages<TradeEvent>("/events", { startTime: start, endTime: now }, 300),
      (p) => {
        raw.events =
          (full || !previousComplete) && p.complete
            ? p.rows
            : mergeRows(old.events, p.rows);
        raw.coverage.push({
          resource: "events",
          complete: p.complete,
          rows: p.rows.length,
        });
      },
    );
    await attempt(
      "positions",
      () =>
        pages<Position>(
          "/positions",
          { startTime: historyStart, endTime: now },
          200,
        ),
      (p) => {
        raw.positions = p.complete ? p.rows : mergeRows(old.positions, p.rows);
        raw.coverage.push({
          resource: "positions",
          complete: p.complete,
          rows: p.rows.length,
        });
      },
    );
    await attempt(
      "openPositions",
      () => pages<Position>("/positions/open", {}, 100),
      (p) => {
        raw.openPositions = p.rows;
        raw.coverage.push({
          resource: "openPositions",
          complete: p.complete,
          rows: p.rows.length,
        });
      },
    );
    for (const state of ["live", "ended"])
      await attempt(
        `theses:${state}`,
        () => centaur<Thesis>("/theses", { limit: 50, state }),
        (p) => {
          raw.theses = mergeRows(raw.theses, p.theses ?? []);
          raw.coverage.push({
            resource: `theses:${state}`,
            complete: (p.theses ?? []).length < 50,
            rows: (p.theses ?? []).length,
          });
        },
      );
    const activeIds = [...new Set(raw.openPositions.map((p) => p.assetId))];
    for (const assetId of activeIds.slice(0, 35))
      await attempt(
        `theses:asset:${assetId}`,
        () => centaur<Thesis>(`/assets/${assetId}/theses`, { limit: 50 }),
        (p) => {
          raw.theses = mergeRows(raw.theses, p.theses ?? []);
        },
      );
    const ids = raw.traders.map((t) => t.id);
    raw.traderStats = [];
    for (let i = 0; i < ids.length; i += 200)
      await attempt(
        "traderStats",
        () =>
          centaur<TraderStats>("/traders/stats", {
            traderIds: ids.slice(i, i + 200).join(","),
          }),
        (p) => {
          raw.traderStats.push(...(p.results ?? []));
        },
      );
    for (const name of [
      "smart-money",
      "specialist-ideas",
      "crowd-fade",
      "leaders-book",
      "trending",
      "early-opportunities",
    ])
      await attempt(
        `signals:${name}`,
        () =>
          centaur(
            `/signals/${name}`,
            name === "leaders-book" ? {} : { limit: 50 },
          ),
        (p) => {
          const b = {
            name,
            at: String(p.calculationAt ?? now),
            results:
              name === "leaders-book" && Array.isArray(p.confluence)
                ? (p.confluence as Record<string, unknown>[])
                : (p.results ?? []),
          };
          raw.baselines = [...raw.baselines.filter((b) => b.name !== name), b];
          raw.coverage.push({
            resource: `signals:${name}`,
            complete: true,
            rows: b.results.length,
          });
        },
      );
    // Hydrate source messages in bounded batches; source time prevents retrospective calls travelling back in time.
    const known = new Set(raw.messages.map((m) => m.id));
    const messageIds = [
      ...new Set(
        raw.events
          .filter((e) => !e.assumed && !e.autoGenerated)
          .map((e) => e.messageId)
          .filter((x): x is string => !!x && !known.has(x)),
      ),
    ];
    for (let i = 0; i < Math.min(messageIds.length, 10000); i += 100)
      await attempt(
        "messages",
        () =>
          centaur<SourceMessage>("/messages", {
            ids: messageIds.slice(i, i + 100).join(","),
            limit: 200,
          }),
        (p) => {
          raw.messages = mergeRows(raw.messages, p.results ?? []);
        },
      );
    raw.coverage.push({
      resource: "messages",
      complete: messageIds.length <= 10000,
      rows: raw.messages.length,
    });
    await attempt(
      "themes",
      () =>
        optionalFeed<{ assetId: number; theme: string }>(
          process.env.THEME_DATA_URL,
        ),
      (rows) => {
        for (const a of raw.assets) {
          const t = rows.find((t) => t.assetId === a.id);
          if (t && typeof t.theme === "string") a.theme = t.theme;
        }
        raw.coverage.push({
          resource: "themes",
          complete: !!process.env.THEME_DATA_URL,
          rows: rows.length,
        });
      },
    );
    await attempt(
      "prices",
      async () => {
        if (process.env.PRICE_DATA_URL)
          return optionalFeed<PricePoint>(process.env.PRICE_DATA_URL);
        if (process.env.TWELVE_DATA_API_KEY) {
          const result = await cachedMarketHistory(raw.assets, old.prices);
          if (result.errors.length)
            raw.coverage.push({
              resource: "market-provider",
              complete: false,
              rows: result.prices.length,
              error: result.errors.join("; "),
            });
          return result.prices;
        }
        return old.prices;
      },
      (rows) => {
        raw.prices = rows.filter(
          (p) =>
            Number.isInteger(p.assetId) &&
            typeof p.date === "string" &&
            Number.isFinite(p.close) &&
            p.close > 0,
        );
        raw.coverage.push({
          resource: "prices",
          complete:
            !!(process.env.PRICE_DATA_URL || process.env.TWELVE_DATA_API_KEY) &&
            !raw.coverage.some(
              (c) => c.resource === "market-provider" && !c.complete,
            ),
          rows: raw.prices.length,
        });
      },
    );
    raw.syncedAt = now;
    await syncEffect("commit-dataset", () => saveRaw(raw));
    invalidate();
    for (const window of WINDOWS)
      await syncEffect(`record-signals-${window}`, () =>
        recordSignals(raw, [window], false),
      );
    await syncEffect("evaluate-alerts", () => evaluateAlerts());
    for (const window of WINDOWS)
      await syncEffect(`materialize-${window}`, () =>
        materialize(raw, [window]),
      );
    invalidate();
    return raw;
  } finally {
    await unlock();
  }
}
export async function recordSignals(
  raw: RawData,
  windows: readonly Window[] = WINDOWS,
  evaluate = true,
) {
  requireCentaurPermission("store");
  const snapshots = await readSnapshots(),
    at = raw.syncedAt ?? new Date().toISOString();
  const pending: Alert[] = [];
  for (const window of windows) {
    const reps = reputation(raw, window),
      cons = consensus(raw, reps);
    const marks = [
      ...new Map(
        raw.openPositions
          .filter(
            (p) => p.currentPrice !== null && p.currentPrice !== undefined,
          )
          .map((p) => [
            p.assetId,
            { assetId: p.assetId, price: p.currentPrice! },
          ]),
      ).values(),
    ];
    const snapshot: Snapshot = {
      id: `${at.slice(0, 13)}:${window}`,
      at,
      window,
      consensus: cons,
      baselines: raw.baselines,
      marks,
    };
    await saveSnapshot(snapshot);
    const findings = intelligence(
      raw,
      reps,
      cons,
      exposure(raw, reps),
      snapshots,
      durableSync() ? Date.parse(at) : Date.now(),
    );
    for (const f of findings) {
      const evidenceEvent = raw.events.find((e) => e.id === f.eventId);
      const evidenceMessage = evidenceEvent?.messageId
        ? raw.messages.find((m) => m.id === evidenceEvent.messageId)
        : undefined;
      pending.push({
        ...f,
        id: `${f.id}:${window}`,
        loggedAt: at,
        window,
        entryPrice: marks.find((m) => m.assetId === f.assetId)?.price ?? null,
        outcome: null,
        evaluatedAt: null,
        evidence: {
          methodVersion: "crowdzero-0.1",
          consensus: cons.find((c) => c.assetId === f.assetId) ?? null,
          traders: f.traderIds.map((id) => {
            const r = reps.find((r) => r.traderId === id);
            return {
              id,
              name:
                raw.traders.find((t) => t.id === id)?.name ?? `Trader #${id}`,
              score: r?.score ?? 50,
              verified: r?.verified ?? false,
              calls: r?.calls ?? 0,
              integrity: r?.integrity ?? null,
            };
          }),
          events: evidenceEvent ? [evidenceEvent] : [],
          messages: evidenceMessage ? [evidenceMessage] : [],
        },
      });
    }
  }
  await insertAlerts(pending);
  if (evaluate) await evaluateAlerts();
}
export async function evaluateAlerts() {
  requireCentaurPermission("store");
  const [alerts, snapshots] = await Promise.all([
    readAlerts(),
    readSnapshots(),
  ]);
  for (const a of alerts) {
    if (a.outcome !== null || !a.entryPrice || !a.assetId || !a.direction)
      continue;
    const due = Date.parse(a.loggedAt) + Number.parseInt(a.window) * DAY;
    if (due > Date.now()) continue;
    const exit = snapshots
      .find(
        (s) => Date.parse(s.at) >= due && Date.parse(s.at) <= due + 6 * 3600000,
      )
      ?.marks.find((m) => m.assetId === a.assetId)?.price;
    if (exit)
      await saveAlert({
        ...a,
        outcome:
          ((100 * (exit - a.entryPrice)) / a.entryPrice) *
          (a.direction === "long" ? 1 : -1),
        evaluatedAt: new Date().toISOString(),
      });
  }
}
