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
        title: "Analytical access is restricted",
        description:
          "Centaur data-use permission does not currently allow this workspace to distribute analytical data. Account settings remain available. No data has been fetched or substituted.",
        measured: false,
      };
    return {
      kind: "unavailable",
      title: isDatabaseFailure(error)
        ? "Database unavailable"
        : "Analytical data unavailable",
      description: isDatabaseFailure(error)
        ? "The database could not be reached for this request. Retry or review the source diagnostics. Unavailable measurements are not zero."
        : "The analytical dataset could not be read. Retry or review the source diagnostics. Unavailable measurements are not zero.",
      measured: false,
    };
  }
  if (!analysis.raw.syncedAt)
    return {
      kind: "pending",
      title: "Initial ingestion is pending",
      description:
        "The data store responded, but no completed ingestion is available. An authorized operator must complete ingestion before measurements can be shown.",
      measured: false,
    };
  if (!analysis.raw.traders.length)
    return {
      kind: "empty",
      title: "The connected dataset is empty",
      description:
        "The last completed ingestion contains no tracked traders. These are measured empty results, not a connection failure.",
      measured: true,
    };
  if (!analysis.reputations.some((r) => r.calls > 0))
    return {
      kind: "insufficient",
      title: "Scored historical evidence is not yet sufficient",
      description:
        "Current source records are available, but mature qualifying calls are insufficient for historical comparisons. Current position counts remain valid.",
      measured: true,
    };
  if (!analysis.raw.openPositions.length && !analysis.findings.length)
    return {
      kind: "zero",
      title: "No current positions or qualifying findings",
      description:
        "The available dataset was evaluated successfully. Zero current positions and findings are measured results; historical evidence remains available.",
      measured: true,
    };
  return {
    kind: "ready",
    title: "Analytical data available",
    description: "Evidence reflects the last completed source ingestion.",
    measured: true,
  };
}
