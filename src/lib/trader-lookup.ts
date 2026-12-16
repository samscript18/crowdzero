import type { Trader } from "./types";
/** Match exact source usernames or profile slugs, never fuzzy display names. */
export function traderIdForUsername(traders: Trader[], username: string) {
  const key = username.trim().replace(/^@/, "").toLowerCase();
  const matches = traders.filter((trader) =>
    [trader.source?.handle, trader.slug].some(
      (value) => value?.replace(/^@/, "").toLowerCase() === key,
    ),
  );
  if (matches.length > 1) throw Error("Trader username ambiguous");
  if (!matches.length) throw Error("Trader not found");
  return matches[0].id;
}
