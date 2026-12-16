import { formatTelegramAlert } from "./telegram-alert-format";
import { isFreshMarketUpdate } from "./alert-freshness";
import { connectedXPublishingOptions } from "./x-publishing-connection";
import { traderIdForUsername } from "./trader-lookup";
import { requireCentaurPermission } from "./centaur-permission";
import { createHash } from "node:crypto";
import { analyze } from "./service";
import { database, readAlerts, saveAlert, acquireLock } from "./store";
import { exposure } from "./engines";
import type { Alert, Window } from "./types";
import { fullReputation } from "./materialized";
import { XAmbiguousError } from "./x-api";
import { deliverXOnce } from "./x-delivery";
export const toolDefinitions = [
  {
    name: "get_trader_score",
    description:
      "Get a trader’s evidence-based reputation, integrity and specialist scores.",
    inputSchema: {
      type: "object",
      properties: {
        traderId: { type: "number" },
        window: { type: "string", enum: ["1D", "7D", "30D"] },
      },
      required: ["traderId"],
    },
  },
  {
    name: "get_consensus",
    description:
      "Get raw, Centaur smart money and CROWDZERO consensus with thesis evidence.",
    inputSchema: {
      type: "object",
      properties: {
        asset: { type: "string" },
        window: { type: "string", enum: ["1D", "7D", "30D"] },
      },
      required: ["asset"],
    },
  },
  {
    name: "check_exposure",
    description:
      "Get theme overlap for followed traders. Units are position counts.",
    inputSchema: {
      type: "object",
      properties: { traderIds: { type: "array", items: { type: "number" } } },
      required: ["traderIds"],
    },
  },
  {
    name: "get_signal_record",
    description:
      "Get published backtest outcomes, sample sizes and uncertainty.",
    inputSchema: {
      type: "object",
      properties: {
        kind: { type: "string" },
        window: { type: "string", enum: ["1D", "7D", "30D"] },
      },
    },
  },
];
export async function runTool(name: string, args: Record<string, unknown>) {
  requireCentaurPermission("distribute");
  const window = (
    ["1D", "7D", "30D"].includes(String(args.window)) ? args.window : "7D"
  ) as Window;
  const a = await analyze(window);
  const provenance = {
    asOf: a.raw.syncedAt,
    window,
    coverage: a.raw.coverage,
    notice:
      "Analytical evidence, not a trade instruction. Fixed-window returns exclude costs and sizing.",
  };
  if (name === "get_trader_score") {
    const id =
        args.traderId === undefined && typeof args.username === "string"
          ? traderIdForUsername(a.raw.traders, args.username)
          : Number(args.traderId),
      r =
        (await fullReputation(id, window)) ??
        a.reputations.find((r) => r.traderId === id);
    if (!r) throw new Error("Trader not found");
    return {
      ...provenance,
      trader: a.raw.traders.find((t) => t.id === id),
      ...r,
    };
  }
  if (name === "get_consensus") {
    const input = String(args.asset ?? "").toLowerCase();
    const asset = a.raw.assets.find(
      (x) =>
        String(x.id) === input ||
        x.symbol.toLowerCase() === input ||
        x.name.toLowerCase() === input,
    );
    if (!asset) throw new Error("Asset not found");
    return {
      ...provenance,
      asset,
      consensus: a.consensus.find((c) => c.assetId === asset.id) ?? null,
    };
  }
  if (name === "check_exposure") {
    if (
      !Array.isArray(args.traderIds) ||
      args.traderIds.some((x) => !Number.isInteger(x))
    )
      throw new Error("traderIds must be an array of integer IDs");
    return {
      ...provenance,
      units: "position counts",
      exposure: exposure(a.raw, a.reputations, args.traderIds as number[]),
      correlations: a.correlations,
    };
  }
  if (name === "get_signal_record")
    return {
      ...provenance,
      records: a.proof.filter(
        (p) =>
          !args.kind ||
          p.name.toLowerCase().includes(String(args.kind).toLowerCase()),
      ),
    };
  throw new Error("Unknown tool");
}
export interface Subscription {
  accountLinked?: boolean;
  chatId: string;
  traderIds: number[];
  assetIds: number[];
  themes: string[];
  active: boolean;
  token: string;
}
export function parseTelegramCommand(text: string) {
  const [raw = "", ...words] = text.trim().split(/\s+/);
  return { command: raw.split("@")[0].toLowerCase(), words };
}
export async function subscription(chatId: string) {
  const db = await database();
  if (!db) return null;
  return db
    .collection<Subscription>("subscriptions")
    .findOne({ chatId }, { projection: { _id: 0 } });
}
export async function saveSubscription(s: Subscription) {
  const db = await database();
  if (!db) throw new Error("MongoDB is required for Telegram subscriptions");
  await db
    .collection("subscriptions")
    .createIndex({ chatId: 1 }, { unique: true });
  await db
    .collection("subscriptions")
    .updateOne({ chatId: s.chatId }, { $set: s }, { upsert: true });
}
export async function telegram(
  chatId: string,
  text: string,
  replyMarkup?: Record<string, unknown>,
  parseMode?: "HTML",
) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not configured");
  const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      ...(parseMode ? { parse_mode: parseMode } : {}),
      link_preview_options: { is_disabled: true },
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    }),
    signal: AbortSignal.timeout(15000),
  });
  const body = await r.json();
  if (!r.ok || !body.ok)
    throw new Error(`Telegram delivery failed (${r.status})`);
}
export function alertText(a: Alert) {
  return `CROWDZERO · ${a.kind.toUpperCase()}\n\n${a.title}\n${a.summary}\n\n${process.env.APP_URL ?? "http://localhost:3000"}/reports/${encodeURIComponent(a.id)}\n\nAnalytical warning, not a trade instruction.`;
}
export function xAlertText(a: Alert) {
  const link = `${process.env.APP_URL ?? "http://localhost:3000"}/reports/${encodeURIComponent(a.id)}`;
  const suffix = `\n\n${link}\nEvidence to investigate.`;
  const title = `CROWDZERO · ${a.title}\n${a.summary}`;
  return `${title.slice(0, Math.max(0, 280 - suffix.length))}${suffix}`;
}
function xIdempotencyKey(alertId: string) {
  return `crowdzero-${createHash("sha256").update(alertId).digest("hex")}`;
}
export async function publishXAlertForOperator(
  alertId: string,
  confirmation?: { confirmed: boolean },
) {
  requireCentaurPermission("publish");
  if (!confirmation?.confirmed)
    throw Error("Explicit operator post confirmation is required");
  const unlock = await acquireLock("alert-publication", 3600);
  try {
    const db = await database();
    if (!db) throw Error("MongoDB is required for publication");
    if (
      await db
        .collection("alertControls")
        .findOne({ alertId, suppressed: true })
    )
      throw Error("Alert delivery is suppressed");
    const alert = (await readAlerts()).find((a) => a.id === alertId);
    if (!alert || alert.kind !== "divergence")
      throw Error("A stored divergence alert ID is required");
    const result = await sendStoredX(db, alert);
    if (result.status !== "sent")
      throw Error(
        "X delivery is blocked or cooling down; inspect persistent delivery state",
      );
    return result;
  } finally {
    await unlock();
  }
}
async function sendStoredX(
  db: NonNullable<Awaited<ReturnType<typeof database>>>,
  alert: Alert,
) {
  try {
    const result = await deliverXOnce(
      db,
      alert,
      await connectedXPublishingOptions(db),
      {
        text: xAlertText(alert),
        idempotencyKey: xIdempotencyKey(alert.id),
        cardPath: `/api/cards/${encodeURIComponent(alert.id)}`,
      },
    );
    if (result.status === "blocked") return result;
    alert.deliveries = {
      ...alert.deliveries,
      x:
        result.status === "sent"
          ? {
              status: "sent",
              at: ("at" in result && result.at) || new Date().toISOString(),
              postId: result.postId,
            }
          : {
              status: "rate_limited",
              at: new Date().toISOString(),
              retryAt: new Date(
                Date.now() + result.retryAfter * 1000,
              ).toISOString(),
            },
    };
    await saveAlert(alert);
    return result;
  } catch (error) {
    alert.deliveries = {
      ...alert.deliveries,
      x: {
        status: error instanceof XAmbiguousError ? "unknown" : "failed",
        at: new Date().toISOString(),
        error: error instanceof Error ? error.message : "Publication failed",
      },
    };
    await saveAlert(alert);
    throw error;
  }
}
export async function publishAlerts(
  bounds: { maxAttempts?: number; deadline?: number } = {},
) {
  if (process.env.PUBLISH_ALERTS !== "true") return { enabled: false, sent: 0 };
  requireCentaurPermission("publish");
  const unlock = await acquireLock("alert-publication", 3600);
  try {
    return await deliverAlerts(bounds);
  } finally {
    await unlock();
  }
}
export async function deliverAlerts({
  loadDatabase = database,
  loadAlerts = readAlerts,
  sendX = sendStoredX,
  maxAttempts = Number.POSITIVE_INFINITY,
  deadline = Number.POSITIVE_INFINITY,
} = {}) {
  requireCentaurPermission("publish");
  const db = await loadDatabase();
  if (!db) throw new Error("MongoDB is required for publishing");
  const alerts = (await loadAlerts())
    .filter(
      (a) =>
        a.window === "7D" && Date.now() - Date.parse(a.loggedAt) < 86400000,
    )
    .slice(0, 20);
  const subs = await db
    .collection<Subscription>("subscriptions")
    .find({ active: true })
    .toArray();
  let sent = 0;
  let attempts = 0;
  for (const a of alerts) {
    if (
      await db
        .collection("alertControls")
        .findOne({ alertId: a.id, suppressed: true })
    )
      continue;
    const destinations = new Set<string>();
    if (process.env.TELEGRAM_CHANNEL_ID)
      destinations.add(process.env.TELEGRAM_CHANNEL_ID);
    for (const s of subs)
      if (
        !s.accountLinked &&
        ((!s.traderIds.length && !s.assetIds.length && !s.themes.length) ||
          s.traderIds.some((id) => a.traderIds.includes(id)) ||
          (a.assetId && s.assetIds.includes(a.assetId)) ||
          (a.theme && s.themes.includes(a.theme)))
      )
        destinations.add(s.chatId);
    for (const chat of destinations) {
      if (!isFreshMarketUpdate(a.at, a.loggedAt)) continue;
      const key = `telegram:${chat}`;
      if (
        ["sent", "sending", "unknown"].includes(
          a.deliveries?.[key]?.status ?? "",
        )
      )
        continue;
      if (attempts >= maxAttempts || Date.now() >= deadline)
        return { enabled: true, sent };
      attempts++;
      a.deliveries = {
        ...a.deliveries,
        [key]: { status: "sending", at: new Date().toISOString() },
      };
      await saveAlert(a);
      try {
        requireCentaurPermission("publish");
        const message = formatTelegramAlert({
          kind: a.kind,
          title: a.title,
          summary: a.summary,
          href: `/dashboard/reports/${encodeURIComponent(a.id)}`,
          at: a.at ?? a.loggedAt,
          detectedAt: a.loggedAt,
          sentAt: new Date(),
        });
        await telegram(chat, message.text, message.replyMarkup, "HTML");
        a.deliveries = {
          ...a.deliveries,
          [key]: { status: "sent", at: new Date().toISOString() },
        };
        sent++;
      } catch (e) {
        const message = e instanceof Error ? e.message : "Delivery failed";
        a.deliveries = {
          ...a.deliveries,
          [key]: {
            status: /timeout|fetch failed|network|socket/i.test(message)
              ? "unknown"
              : "failed",
            at: new Date().toISOString(),
            error: message,
          },
        };
      }
      await saveAlert(a);
    }
    const xConfigured =
      !!(await db
        .collection("platformIntegrations")
        .findOne({ id: "x-publishing" })) ||
      !!process.env.X_USER_ACCESS_TOKEN ||
      process.env.X_PUBLISH_AUTH_MODE === "oauth1";
    if (xConfigured && a.kind === "divergence") {
      if (Number.isFinite(maxAttempts)) {
        const prior = await db
          .collection("x_publications")
          .findOne({ alertId: a.id });
        if (
          ["sent", "sending", "unknown", "failed"].includes(
            prior?.status || "",
          ) ||
          ["sent", "sending", "unknown", "failed"].includes(
            a.deliveries?.x?.status || "",
          )
        )
          continue;
        if (prior?.retryAt && new Date(prior.retryAt).getTime() > Date.now())
          continue;
      }
      if (attempts >= maxAttempts || Date.now() >= deadline)
        return { enabled: true, sent };
      attempts++;
      try {
        const result = await sendX(db, a);
        if (
          result.status === "sent" &&
          !("recovered" in result && result.recovered)
        )
          sent++;
      } catch {
        /* persistent state is retained; never retry unknown outcomes */
      }
    }
  }
  return { enabled: true, sent };
}
