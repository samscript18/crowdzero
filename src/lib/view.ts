import type { Analysis } from "./types";
/** Keep raw ingestion history on the server; send only the evidence this page renders. */
export function prepareView(
  a: Analysis,
  page: string,
  detail?: string,
): Analysis {
  const selected =
    page === "traders" && detail
      ? a.raw.traders.find((t) => String(t.id) === detail || t.slug === detail)
      : undefined;
  const report =
    page === "reports" && detail
      ? [...a.findings, ...a.alerts].find((f) => f.id === detail)
      : undefined;
  const events = selected
    ? a.raw.events.filter((e) => e.traderId === selected.id)
    : report?.eventId
      ? a.raw.events.filter((e) => e.id === report.eventId)
      : [];
  const messageIds = new Set(events.map((e) => e.messageId));
  return {
    ...a,
    raw: {
      ...a.raw,
      events,
      positions: [],
      prices: page === "settings" ? a.raw.prices : [],
      theses: [],
      baselines: [],
      traderStats: selected
        ? a.raw.traderStats.filter((s) => s.traderId === selected.id)
        : [],
      messages: a.raw.messages.filter((m) => messageIds.has(m.id)),
    },
    reputations: a.reputations.map((r) => ({
      ...r,
      history: r.traderId === selected?.id ? r.history : [],
      specialists: r.traderId === selected?.id ? r.specialists : [],
    })),
    snapshots: ["overview", "consensus"].includes(page)
      ? a.snapshots
          .filter((s) => s.window === a.window)
          .slice(-168)
          .map((s) => ({ ...s, baselines: [], marks: [] }))
      : [],
  };
}
