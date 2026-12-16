import { database } from "./store";
import { themeLabel } from "./display-copy";
import { analyze } from "./service";
import { centaurPermission } from "./centaur-permission";
import { isQuietTime } from "./personal-notifications";
import type { Asset, Trader } from "./types";

async function linkedAccount(userId: string) {
  const { auth } = await import("./auth");
  return (await (await auth()).$context).internalAdapter.findUserById(userId);
}
const clean = (value: string) => value.replace(/[\r\n\t]+/g, " ").slice(0, 80);
function section(title: string, values: string[]) {
  return `${title} (${values.length})\n${
    values.length
      ? values
          .slice(0, 10)
          .map((value) => `• ${clean(value)}`)
          .join("\n")
      : "None followed yet."
  }${values.length > 10 ? `\n…and ${values.length - 10} more.` : ""}`;
}
export async function telegramListReply(
  chatId: string,
  {
    loadDatabase = database,
    getAnalysis = analyze,
    getAccount = linkedAccount,
    canReadLabels = () => centaurPermission("distribute"),
    deliveryEnabled = () =>
      process.env.PERSONAL_ALERT_DELIVERY_ENABLED === "true" &&
      centaurPermission("publish"),
    now = () => new Date(),
  } = {},
) {
  try {
    const db = await loadDatabase();
    if (!db) throw Error("Unavailable");
    const link = await db.collection("telegramLinks").findOne({ chatId });
    let traders: number[],
      assets: number[],
      themes: string[],
      status: string[],
      footer: string;
    if (link) {
      // A Telegram association identifies the owner; reload account eligibility.
      const account = await getAccount(link.userId);
      if (
        !account ||
        !account.emailVerified ||
        (account as { suspended?: boolean }).suspended
      )
        return "Your account’s alert settings are unavailable. Sign in to CROWDZERO to check your account.";
      const [preferences, follows, lists, terms] = await Promise.all([
        db
          .collection("personal_preferences")
          .findOne({ userId: link.userId, id: "default" }),
        db
          .collection("personal_following")
          .find({ userId: link.userId })
          .toArray(),
        db
          .collection("personal_watchlists")
          .find({ userId: link.userId })
          .toArray(),
        db
          .collection("termsAcceptances")
          .findOne({ userId: link.userId, version: "2026-12-16" }),
      ]);
      const traderIds = new Set(follows.map((row) => Number(row.id))),
        assetIds = new Set<number>(),
        topicNames = new Set<string>();
      for (const list of lists)
        for (const entry of list.entries || []) {
          if (entry.type === "trader") traderIds.add(Number(entry.id));
          if (entry.type === "asset") assetIds.add(Number(entry.id));
          if (entry.type === "theme") topicNames.add(String(entry.id));
        }
      traders = [...traderIds];
      assets = [...assetIds];
      themes = [...topicNames];
      const enabled = preferences?.telegram === true;
      const timezone = preferences?.timezone || "UTC";
      const start = preferences?.quietStart || "22:00",
        end = preferences?.quietEnd || "07:00";
      const frequency =
        preferences?.frequency === "daily"
          ? "Daily"
          : preferences?.frequency === "weekly"
            ? "Weekly"
            : "As updates arrive";
      status = [
        `Telegram alerts: ${enabled ? "Enabled" : "Paused"}`,
        `Schedule: ${frequency}`,
        `Quiet hours: ${start === end ? "Off" : `${start}–${end} (${timezone})`}`,
        ...(!enabled
          ? ["Use /start to resume personal alerts."]
          : !terms
            ? [
                "Delivery is paused until you accept the current terms in CROWDZERO.",
              ]
            : !deliveryEnabled()
              ? ["Delivery is currently paused by the platform."]
              : isQuietTime(now(), timezone, start, end)
                ? ["You’re in quiet hours now. Delivery resumes afterward."]
                : []),
      ];
      footer =
        "Manage your follows, watchlists and alert preferences in your CROWDZERO workspace. Use /stop to pause Telegram alerts.";
    } else {
      const subscription = await db
        .collection("subscriptions")
        .findOne({ chatId });
      traders = [...new Set<number>(subscription?.traderIds || [])];
      assets = [...new Set<number>(subscription?.assetIds || [])];
      themes = [...new Set<string>(subscription?.themes || [])];
      status = [
        `Bot alerts: ${subscription?.active === true ? "Enabled" : "Paused"}`,
        "Your Telegram chat is not linked to a CROWDZERO account.",
      ];
      footer =
        "Connect Telegram in CROWDZERO account settings for personal alert preferences. Use /help for commands.";
    }
    let labels: { traders: Trader[]; assets: Asset[] } | null = null;
    if ((traders.length || assets.length) && canReadLabels()) {
      try {
        labels = (await getAnalysis()).raw;
      } catch {
        /* Keep followed topics visible when analytics are unavailable. */
      }
    }
    const traderNames = traders.map((id) => {
      const trader = labels?.traders.find((item) => item.id === id);
      return trader
        ? `${trader.name}${trader.source?.handle ? ` (@${trader.source.handle.replace(/^@/, "")})` : ""}`
        : `Trader #${id} — name unavailable`;
    });
    const assetNames = assets.map((id) => {
      const asset = labels?.assets.find((item) => item.id === id);
      return asset
        ? `${asset.name} (${asset.symbol})`
        : `Asset #${id} — name unavailable`;
    });
    return [
      "Your followed topics",
      status.join("\n"),
      section("Traders", traderNames),
      section("Assets", assetNames),
      section("Themes", themes.map(themeLabel)),
      footer,
    ].join("\n\n");
  } catch {
    return "Your followed topics are temporarily unavailable. Please try /list again shortly.";
  }
}
