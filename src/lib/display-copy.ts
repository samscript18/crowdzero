export function themeLabel(theme: string) {
  return theme
    .replace(/^Unclassified\s*·\s*/i, "")
    .replace(/^Unclassified$/i, "Other assets");
}

/** Translate legacy saved summaries for display without rewriting source records. */
export function readableSummary(text: string) {
  return text.replace(
    /Score (\d+(?:\.\d+)?) · (short|long) · source event #\d+\./g,
    (_, score: string, direction: string) =>
      `This trader has a score of ${Number(score)} out of 100. This position benefits if the price ${direction === "short" ? "falls" : "rises"}.`,
  );
}
export function findingLabel(kind: string) {
  return (
    (
      {
        divergence: "Traders disagree",
        "consensus-break": "Market views changed",
        crowding: "Shared market risk",
        reversal: "Trader changed direction",
        increase: "Trader increased a position",
        thesis: "Trading view update",
        outcome: "Trade result",
        reputation: "Trader score update",
        security: "Account security",
      } as Record<string, string>
    )[kind] || kind.replaceAll("-", " ").replaceAll("_", " ")
  );
}
export function positionLabel(direction: string) {
  return direction === "long"
    ? "Long (price rising)"
    : direction === "short"
      ? "Short (price falling)"
      : direction;
}
