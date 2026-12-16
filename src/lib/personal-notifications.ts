import { formatTelegramAlert } from "./telegram-alert-format";
import { isFreshMarketUpdate } from "./alert-freshness";
import { archivedReport } from "./reports";
import { requireCentaurPermission } from "./centaur-permission";
import type { Db } from "mongodb";
import { analyze } from "./service";
import { database } from "./store";
import { telegram } from "./integrations";
import { sendAccountEmail } from "./email";
export async function refreshUserNotifications(
  db: Db,
  userId: string,
  getAnalysis: typeof analyze = analyze,
) {
  requireCentaurPermission("store");
  const [follows, lists, preferences] = await Promise.all([
    db.collection("personal_following").find({ userId }).limit(1000).toArray(),
    db.collection("personal_watchlists").find({ userId }).limit(100).toArray(),
    db.collection("personal_preferences").findOne({ userId, id: "default" }),
  ]);
  const traders = new Set(follows.map((f) => Number(f.id))),
    assets = new Set<number>(),
    themes = new Set<string>();
  for (const list of lists)
    for (const entry of list.entries || []) {
      if (entry.type === "trader") traders.add(Number(entry.id));
      if (entry.type === "asset") assets.add(Number(entry.id));
      if (entry.type === "theme") themes.add(entry.id);
    }
  if (!traders.size && !assets.size && !themes.size) return;
  const a = await getAnalysis();
  const relevant = (f: {
    traderIds: number[];
    assetId?: number;
    theme?: string;
  }) =>
    f.traderIds.some((id) => traders.has(id)) ||
    (f.assetId && assets.has(f.assetId)) ||
    (f.theme && themes.has(f.theme));
  const notifications: {
    id: string;
    title: string;
    summary: string;
    kind: string;
    at: string;
    reportId: string;
    href?: string;
  }[] = a.findings
    .filter(
      (f) =>
        relevant(f) &&
        (f.kind !== "divergence" ||
          f.severity >= (preferences?.minimumDivergence || 0)) &&
        (!preferences?.minimumReputation ||
          f.traderIds.some(
            (id) =>
              (a.reputations.find((r) => r.traderId === id)?.score || 0) >=
              preferences.minimumReputation,
          )),
    )
    .map((f) => ({
      id: f.id,
      title: f.title,
      summary: f.summary,
      kind: f.kind,
      at: f.at,
      reportId: archivedReport(a.alerts, f.id, a.window)?.id ?? f.id,
    }));
  for (const alert of a.alerts.filter(
    (f) => relevant(f) && f.evaluatedAt && f.outcome !== null,
  ))
    notifications.push({
      id: "outcome:" + alert.id,
      title: "Signal outcome updated: " + alert.title,
      summary:
        "Historical outcome is available. Inspect its evidence and limitations.",
      kind: "outcome" as (typeof a.findings)[number]["kind"],
      at: alert.evaluatedAt!,
      reportId: alert.id,
    });
  const scores = db.collection("personalScoreSnapshots");
  await scores.createIndex({ userId: 1, traderId: 1 }, { unique: true });
  for (const traderId of traders) {
    const reputation = a.reputations.find((r) => r.traderId === traderId);
    if (!reputation) continue;
    const previous = await scores.findOne({ userId, traderId });
    const trader = a.raw.traders.find((item) => item.id === traderId);
    const traderName = trader
      ? `${trader.name}${trader.source?.handle ? ` (@${trader.source.handle.replace(/^@/, "")})` : ""}`
      : `Trader #${traderId}`;
    if (previous && Math.abs(previous.score - reputation.score) >= 1)
      notifications.push({
        id: `reputation:${traderId}:${reputation.score.toFixed(2)}:${new Date().toISOString().slice(0, 10)}`,
        title: `${traderName} · score changed`,
        summary: `${traderName}: reputation moved from ${Number(previous.score).toFixed(1)} to ${reputation.score.toFixed(1)} between observations. Inspect the current sample and integrity evidence.`,
        kind: "reputation",
        at: new Date().toISOString(),
        reportId: "",
        href: "/dashboard/traders/" + traderId,
      });
    await scores.updateOne(
      { userId, traderId },
      {
        $set: { score: reputation.score, observedAt: new Date() },
        $setOnInsert: { userId, traderId },
      },
      { upsert: true },
    );
  }
  const collection = db.collection("personal_notifications");
  await collection.createIndex({ userId: 1, id: 1 }, { unique: true });
  for (const n of notifications
    .filter(
      (n) =>
        !preferences?.categories || preferences.categories.includes(n.kind),
    )
    .slice(0, 100))
    await collection.updateOne(
      { userId, id: n.id },
      {
        $setOnInsert: {
          ...n,
          userId,
          href:
            n.href || "/dashboard/reports/" + encodeURIComponent(n.reportId),
          readAt: null,
          createdAt: new Date(),
          inApp: preferences?.inApp !== false,
        },
      },
      { upsert: true },
    );
}
export function isQuietTime(
  now: Date,
  timezone: string,
  start: string,
  end: string,
) {
  if (start === end) return false;
  try {
    const current = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(now);
    return start < end
      ? current >= start && current < end
      : current >= start || current < end;
  } catch {
    return true;
  }
}
async function notificationAccount(userId: string) {
  // Better Auth uses ObjectId identities; obtain the user through its adapter.
  const { auth } = await import("./auth");
  return (await (await auth()).$context).internalAdapter.findUserById(userId);
}

export async function deliverPersonalNotifications(
  {
    userId,
    maxAttempts = Number.POSITIVE_INFINITY,
    deadline = Number.POSITIVE_INFINITY,
  }: { userId?: string; maxAttempts?: number; deadline?: number } = {},
  {
    loadDatabase = database,
    loadAccount = notificationAccount,
    refreshNotifications = refreshUserNotifications,
    sendTelegram = telegram,
    sendEmail = sendAccountEmail,
  } = {},
) {
  if (process.env.PERSONAL_ALERT_DELIVERY_ENABLED !== "true") return 0;
  requireCentaurPermission("publish");
  const db = await loadDatabase();
  if (!db) return 0;
  let delivered = 0;
  let attempts = 0;
  for await (const preference of db
    .collection("personal_preferences")
    .find({ id: "default", ...(userId ? { userId } : {}) })
    .batchSize(100)) {
    if (
      !(await db
        .collection("termsAcceptances")
        .findOne({ userId: preference.userId, version: "2026-12-16" }))
    )
      continue;
    const account = await loadAccount(preference.userId);
    if (!account || (account as { suspended?: boolean }).suspended) continue;
    await refreshNotifications(db, preference.userId);
    if (
      isQuietTime(
        new Date(),
        preference.timezone || "UTC",
        preference.quietStart || "22:00",
        preference.quietEnd || "07:00",
      )
    )
      continue;
    const interval =
      preference.frequency === "weekly"
        ? 7 * 86400000
        : preference.frequency === "daily"
          ? 86400000
          : 0;
    if (
      preference.lastDeliveryAt &&
      Date.now() - new Date(preference.lastDeliveryAt).getTime() < interval
    )
      continue;
    const channels = ["email", "telegram"].filter(
      (channel) => preference[channel] === true,
    );
    if (!channels.length) continue;
    const pending = await db
      .collection("personal_notifications")
      .find({
        userId: preference.userId,
        $or: channels.map((channel) => ({
          [`delivery_${channel}`]: { $exists: false },
        })),
      })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray();
    for (const n of pending)
      for (const channel of ["email", "telegram"]) {
        if (preference[channel] !== true) continue;
        const key = `delivery_${channel}`;
        if (n[key] !== undefined) continue;
        if (Date.now() >= deadline) return delivered;
        if (
          n.kind !== "security" &&
          !["daily", "weekly"].includes(preference.frequency) &&
          !isFreshMarketUpdate(n.at, n.createdAt)
        ) {
          // Retain the inbox record, but don't drain an old backlog as live market news.
          await db
            .collection("personal_notifications")
            .updateOne(
              { _id: n._id, [key]: { $exists: false } },
              { $set: { [key]: "expired" } },
            );
          continue;
        }
        if (attempts >= maxAttempts || Date.now() >= deadline) return delivered;
        attempts++;
        const claimed = await db
          .collection("personal_notifications")
          .updateOne(
            { _id: n._id, [key]: { $exists: false } },
            { $set: { [key]: "sending" } },
          );
        if (!claimed.modifiedCount) continue;
        try {
          requireCentaurPermission("publish");
          const url = new URL(n.href, process.env.APP_URL).toString();
          if (channel === "email") {
            if (!account.emailVerified) throw Error("Email unavailable");
            await sendEmail(account.email, n.title, url);
          } else {
            const link = await db
              .collection("telegramLinks")
              .findOne({ userId: preference.userId });
            if (!link) throw Error("Telegram unlinked");
            let title = n.title,
              summary = n.summary || "";
            if (n.kind === "reputation" && /^Trader \d+:/.test(summary)) {
              try {
                const traderId = Number(summary.match(/^Trader (\d+):/)?.[1]);
                const trader = (await analyze()).raw.traders.find(
                  (item) => item.id === traderId,
                );
                if (trader) {
                  const name = `${trader.name}${trader.source?.handle ? ` (@${trader.source.handle.replace(/^@/, "")})` : ""}`;
                  title = `${name} · score changed`;
                  summary = summary.replace(/^Trader \d+:/, `${name}:`);
                }
              } catch {
                /* Preserve the update when names cannot be loaded. */
              }
            }
            const message = formatTelegramAlert({
              kind: n.kind || "update",
              title,
              summary,
              href: n.href,
              at: n.at ?? n.createdAt,
              detectedAt: n.createdAt,
              sentAt: new Date(),
            });
            await sendTelegram(
              link.chatId,
              message.text,
              message.replyMarkup,
              "HTML",
            );
          }
          await db
            .collection("personal_notifications")
            .updateOne({ _id: n._id }, { $set: { [key]: "sent" } });
          delivered++;
        } catch {
          await db
            .collection("personal_notifications")
            .updateOne({ _id: n._id }, { $set: { [key]: "unknown" } });
        }
      }
    if (Number.isFinite(maxAttempts) && pending.length >= 50) continue;
    await db
      .collection("personal_preferences")
      .updateOne(
        { _id: preference._id },
        { $set: { lastDeliveryAt: new Date() } },
      );
  }
  return delivered;
}
