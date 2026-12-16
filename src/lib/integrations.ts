import { createHash } from "node:crypto";
import { analyze } from "./service";
import { database, readAlerts, saveAlert, acquireLock } from "./store";
import { exposure } from "./engines";
import type { Alert, Window } from "./types";
import { fullReputation } from "./materialized";
import { publishXPost, XAmbiguousError } from "./x-api";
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
    const id = Number(args.traderId),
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
export async function telegram(chatId: string, text: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not configured");
  const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      link_preview_options: { is_disabled: true },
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
export async function publishXAlertForOperator(alertId: string) {
  const alert = (await readAlerts()).find((a) => a.id === alertId);
  if (!alert || alert.kind !== "divergence")
    throw new Error("A stored divergence alert ID is required");
  if (
    ["sent", "sending", "unknown"].includes(alert.deliveries?.x?.status ?? "")
  )
    throw new Error("This alert already has a sent or ambiguous X delivery");
  if (!process.env.X_USER_ACCESS_TOKEN)
    throw new Error(
      "X_USER_ACCESS_TOKEN with tweet.write and media.write is required for the operator card post",
    );
  alert.deliveries = {
    ...alert.deliveries,
    x: { status: "sending", at: new Date().toISOString() },
  };
  await saveAlert(alert);
  try {
    const result = await publishXPost(
      {
        userAccessToken: process.env.X_USER_ACCESS_TOKEN,
        appUrl: process.env.APP_URL ?? "http://localhost:3000",
      },
      {
        text: xAlertText(alert),
        idempotencyKey: xIdempotencyKey(alert.id),
        cardPath: process.env.X_USER_ACCESS_TOKEN
          ? `/api/cards/${encodeURIComponent(alert.id)}`
          : undefined,
      },
    );
    if (result.status !== "sent")
      throw new Error("X rate limited operator post");
    alert.deliveries.x = {
      status: "sent",
      at: new Date().toISOString(),
      postId: result.postId,
    };
    await saveAlert(alert);
    return { status: result.status, postId: result.postId };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Publication failed";
    alert.deliveries.x = {
      status:
        error instanceof XAmbiguousError ||
        /timeout|fetch failed|network|socket/i.test(message)
          ? "unknown"
          : "failed",
      at: new Date().toISOString(),
      error: message,
    };
    await saveAlert(alert);
    throw error;
  }
}
export async function publishAlerts() {
  if (process.env.PUBLISH_ALERTS !== "true") return { enabled: false, sent: 0 };
  const unlock = await acquireLock("alert-publication", 3600);
  try {
    return await deliverAlerts();
  } finally {
    await unlock();
  }
}
async function deliverAlerts() {
  const db = await database();
  if (!db) throw new Error("MongoDB is required for publishing");
  const alerts = (await readAlerts())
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
  for (const a of alerts) {
    if (
      await db
        .collection("alertControls")
        .findOne({ alertId: a.id, suppressed: true })
    )
      continue;
    if (
      process.env.PUBLICATION_APPROVAL_REQUIRED === "true" &&
      !(await db.collection("alertControls").findOne({
        alertId: a.id,
        approvedAt: { $exists: true },
        suppressed: false,
      }))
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
      const key = `telegram:${chat}`;
      if (
        ["sent", "sending", "unknown"].includes(
          a.deliveries?.[key]?.status ?? "",
        )
      )
        continue;
      a.deliveries = {
        ...a.deliveries,
        [key]: { status: "sending", at: new Date().toISOString() },
      };
      await saveAlert(a);
      try {
        await telegram(chat, alertText(a));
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
    const xConfigured = !!process.env.X_USER_ACCESS_TOKEN;
    const priorX = a.deliveries?.x;
    if (
      xConfigured &&
      a.kind === "divergence" &&
      !["sent", "sending", "unknown"].includes(priorX?.status ?? "")
    ) {
      a.deliveries = {
        ...a.deliveries,
        x: { status: "sending", at: new Date().toISOString() },
      };
      await saveAlert(a);
      try {
        let result = await publishXPost(
          {
            userAccessToken: process.env.X_USER_ACCESS_TOKEN!,
            appUrl: process.env.APP_URL ?? "http://localhost:3000",
          },
          {
            text: xAlertText(a),
            idempotencyKey: xIdempotencyKey(a.id),
            cardPath: process.env.X_USER_ACCESS_TOKEN
              ? `/api/cards/${encodeURIComponent(a.id)}`
              : undefined,
          },
        );
        if (result.status === "rate_limited") {
          const delay = Math.min(Math.max(result.retryAfter, 1), 60) * 1000;
          await new Promise((resolve) => setTimeout(resolve, delay));
          result = await publishXPost(
            {
              userAccessToken: process.env.X_USER_ACCESS_TOKEN!,
              appUrl: process.env.APP_URL ?? "http://localhost:3000",
            },
            {
              text: xAlertText(a),
              idempotencyKey: xIdempotencyKey(a.id),
              cardPath: process.env.X_USER_ACCESS_TOKEN
                ? `/api/cards/${encodeURIComponent(a.id)}`
                : undefined,
            },
          );
        }
        a.deliveries.x =
          result.status === "sent"
            ? {
                status: "sent",
                at: new Date().toISOString(),
                postId: result.postId,
              }
            : {
                status: "failed",
                at: new Date().toISOString(),
                error: "X rate limit persisted after bounded retry",
              };
        if (result.status === "sent") sent++;
      } catch (e) {
        const message = e instanceof Error ? e.message : "Publication failed";
        a.deliveries.x = {
          status:
            e instanceof XAmbiguousError ||
            /timeout|fetch failed|network|socket/i.test(message)
              ? "unknown"
              : "failed",
          at: new Date().toISOString(),
          error: message,
        };
      }
      await saveAlert(a);
    }
  }
  return { enabled: true, sent };
}
