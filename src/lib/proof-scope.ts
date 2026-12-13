import type { RawData, Snapshot, Alert, Window } from "./types";
import { proof } from "./engines";
import { themeFor } from "./themes";
export function scopedProof(
  raw: RawData,
  snapshots: Snapshot[],
  alerts: Alert[],
  window: Window,
  assetId?: number,
  theme?: string,
) {
  const ids = new Set(
    raw.assets
      .filter(
        (a) =>
          (assetId === undefined || a.id === assetId) &&
          (!theme || themeFor(a) === theme),
      )
      .map((a) => a.id),
  );
  return proof(
    { ...raw, positions: raw.positions.filter((p) => ids.has(p.assetId)) },
    snapshots.map((s) => ({
      ...s,
      consensus: s.consensus.filter((c) => ids.has(c.assetId)),
      baselines: s.baselines.map((b) => ({
        ...b,
        results: b.results.filter((r) => ids.has(Number(r.assetId))),
      })),
    })),
    alerts.filter((a) =>
      a.assetId
        ? ids.has(a.assetId)
        : !assetId && (!theme || a.theme === theme),
    ),
    window,
  );
}
