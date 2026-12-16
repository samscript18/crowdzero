import type { Analysis } from "./types";
export type WorkspaceDataState = {
  kind:
    | "restricted"
    | "unavailable"
    | "pending"
    | "empty"
    | "insufficient"
    | "zero"
    | "ready";
  title: string;
  description: string;
  measured: boolean;
};
export function isDatabaseFailure(error: unknown) {
  const e = error as { name?: string; message?: string; code?: string };
  return (
    /^Mongo|^Database/.test(e?.name || "") ||
    /MONGODB_URI|querySrv|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|server selection/i.test(
      e?.message || "",
    ) ||
    ["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN"].includes(e?.code || "")
  );
}
export function workspaceDataState(
  analysis: Analysis,
  error?: unknown,
): WorkspaceDataState {
  if (error) {
    if ((error as { name?: string }).name === "CentaurPermissionError")
      return {
        kind: "restricted",
        title: "Market data is not available for this workspace",
        description:
          "The workspace does not currently have permission to show Centaur market data. You can still use your account settings. No market data has been loaded.",
        measured: false,
      };
    return {
      kind: "unavailable",
      title: isDatabaseFailure(error)
        ? "We couldn’t connect to the database"
        : "We couldn’t load the market data",
      description: isDatabaseFailure(error)
        ? "Please try again in a moment. You can check Data status for more details. Missing results are left blank."
        : "Please try again or check Data status. Missing results are left blank.",
      measured: false,
    };
  }
  if (!analysis.raw.syncedAt)
    return {
      kind: "pending",
      title: "Waiting for the first data update",
      description:
        "The connection is working, but the first update has not finished. Results will appear after an administrator completes it.",
      measured: false,
    };
  if (!analysis.raw.traders.length)
    return {
      kind: "empty",
      title: "No traders in the latest update",
      description:
        "The latest update completed successfully but did not include any tracked traders.",
      measured: true,
    };
  if (!analysis.reputations.some((r) => r.calls > 0))
    return {
      kind: "insufficient",
      title: "More trading history is needed",
      description:
        "You can view current positions. We need more completed calls before we can compare past performance.",
      measured: true,
    };
  if (!analysis.raw.openPositions.length && !analysis.findings.length)
    return {
      kind: "zero",
      title: "No open positions or new reports",
      description:
        "We checked the latest data and found no open positions or new reports. Past results are still available.",
      measured: true,
    };
  return {
    kind: "ready",
    title: "Market data is ready",
    description: "Results are based on the latest completed data update.",
    measured: true,
  };
}
