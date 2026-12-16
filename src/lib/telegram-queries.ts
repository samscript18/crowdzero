import { runTool } from "./integrations";
import type { Consensus, Reputation, Trader, Asset } from "./types";
const numeric = (value: number | null | undefined, suffix = "") =>
  typeof value === "number" && Number.isFinite(value)
    ? `${value.toFixed(1)}${suffix}`
    : "Unavailable";
export async function telegramQueryReply(
  command: "/score" | "/consensus",
  words: string[],
  run: typeof runTool = runTool,
) {
  if (
    command === "/score" &&
    (words.length !== 1 ||
      !/^@?[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,99}$/.test(words[0]) ||
      (/^\d+$/.test(words[0]) &&
        (!Number.isSafeInteger(Number(words[0])) || Number(words[0]) < 1)))
  )
    return "Use /score @username with the trader’s source username shown in CROWDZERO. You can also use /score 123 with a trader ID.";

  if (
    command === "/consensus" &&
    (!words.length || words.join(" ").length > 100)
  )
    return "Use /consensus <asset symbol or name>, for example /consensus BTC.";
  try {
    if (command === "/score") {
      const result = (await run("get_trader_score", {
        ...(/^\d+$/.test(words[0])
          ? { traderId: Number(words[0]) }
          : { username: words[0].replace(/^@/, "") }),
      })) as Reputation & { trader?: Trader; asOf?: string; window?: string };
      return [
        `${result.trader?.name || `Trader ${words[0]}`} — track record`,
        `Score: ${numeric(result.score)}/100`,
        `Qualifying calls: ${result.calls ?? "Unavailable"}`,
        `Record quality: ${numeric(result.integrity)}`,
        `Verified: ${result.verified ? "Yes" : "No"}`,
        `Window: ${result.window || "7D"} · Data as of: ${result.asOf || "Unavailable"}`,
        "Analytical evidence, not a trade instruction. Past results do not guarantee future returns.",
      ].join("\n");
    }
    const result = (await run("get_consensus", { asset: words.join(" ") })) as {
      asset: Asset;
      consensus: Consensus | null;
      asOf?: string;
      window?: string;
    };
    if (!result.consensus)
      return `No market-view sample is available for ${result.asset.symbol} yet. Try another asset.`;
    return [
      `${result.asset.name} (${result.asset.symbol}) — market views`,
      `Crowd long: ${numeric(result.consensus.raw, "%")}`,
      `Reputation-weighted long: ${numeric(result.consensus.weighted, "%")}`,
      `Traders: ${result.consensus.traders} · Long: ${result.consensus.longs} · Short: ${result.consensus.shorts}`,
      `Window: ${result.window || "7D"} · Data as of: ${result.asOf || "Unavailable"}`,
      "Trader counts, not position sizes. Analytical evidence, not a trade instruction.",
    ].join("\n");
  } catch (error) {
    if (error instanceof Error && error.message === "Trader not found")
      return "No trader was found. Use their exact source username or profile slug from CROWDZERO, or try their numeric trader ID.";
    if (error instanceof Error && error.message === "Trader username ambiguous")
      return "More than one trader uses that username. Use the numeric ID in their CROWDZERO profile URL to choose the right trader.";
    if (error instanceof Error && error.message === "Asset not found")
      return "No asset was found for that symbol or name. Try /consensus BTC.";
    return "Market data is temporarily unavailable. Please try again shortly. Use /help for command examples.";
  }
}
