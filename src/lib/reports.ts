import { WINDOWS, type Alert, type Analysis, type Window } from "./types";

/** Old notification links used a live finding ID without its archive timeframe. */
export function reportIds(id: string, window: Window) {
  if (WINDOWS.some((value) => id.endsWith(`:${value}`))) return [id];
  return [
    id,
    `${id}:${window}`,
    ...WINDOWS.filter((value) => value !== window).map(
      (value) => `${id}:${value}`,
    ),
  ];
}

export function archivedReport(alerts: Alert[], id: string, window: Window) {
  for (const candidate of reportIds(id, window)) {
    const report = alerts.find((alert) => alert.id === candidate);
    if (report) return report;
  }
}

export function findReport(
  analysis: Pick<Analysis, "findings" | "alerts" | "window">,
  id: string,
) {
  return (
    archivedReport(analysis.alerts, id, analysis.window) ??
    analysis.findings.find((finding) => finding.id === id)
  );
}
