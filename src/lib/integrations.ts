import { analyze } from "./service";
import { database, readAlerts, saveAlert, acquireLock } from "./store";
import { exposure } from "./engines";
import type { Alert, Window } from "./types";
import { fullReputation } from "./materialized";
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
  chatId: string;
  traderIds: number[];
  assetIds: number[];
  themes: string[];
  active: boolean;
  token: string;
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
    const destinations = new Set<string>();
    if (process.env.TELEGRAM_CHANNEL_ID)
      destinations.add(process.env.TELEGRAM_CHANNEL_ID);
    for (const s of subs)
      if (
        (!s.traderIds.length && !s.assetIds.length && !s.themes.length) ||
        s.traderIds.some((id) => a.traderIds.includes(id)) ||
        (a.assetId && s.assetIds.includes(a.assetId)) ||
        (a.theme && s.themes.includes(a.theme))
      )
        destinations.add(s.chatId);
    for (const chat of destinations) {
      const key = `telegram:${chat}`;
      if (a.deliveries?.[key]?.status === "sent") continue;
      try {
        await telegram(chat, alertText(a));
        a.deliveries = {
          ...a.deliveries,
          [key]: { status: "sent", at: new Date().toISOString() },
        };
        sent++;
      } catch (e) {
        a.deliveries = {
          ...a.deliveries,
          [key]: {
            status: "failed",
            at: new Date().toISOString(),
            error: e instanceof Error ? e.message : "Delivery failed",
          },
        };
      }
      await saveAlert(a);
    }
    if (
      (process.env.X_USER_ACCESS_TOKEN || process.env.X_BEARER_TOKEN) &&
      a.kind === "divergence" &&
      a.deliveries?.x?.status !== "sent"
    ) {
      try {
        const r = await fetch("https://api.x.com/2/tweets", {
          method: "POST",
          headers: {
            authorization: `Bearer ${process.env.X_USER_ACCESS_TOKEN ?? process.env.X_BEARER_TOKEN}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({ text: xAlertText(a) }),
          signal: AbortSignal.timeout(15000),
        });
        if (!r.ok) throw new Error(`X publication failed (${r.status})`);
        a.deliveries = {
          ...a.deliveries,
          x: { status: "sent", at: new Date().toISOString() },
        };
        sent++;
      } catch (e) {
        a.deliveries = {
          ...a.deliveries,
          x: {
            status: "failed",
            at: new Date().toISOString(),
            error: e instanceof Error ? e.message : "Publication failed",
          },
        };
      }
      await saveAlert(a);
    }
  }
  return { enabled: true, sent };
}
