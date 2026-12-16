import { durableSync, syncDataStep, syncNow } from "./durable-sync";
import { z } from "zod";
import type { Asset, PricePoint } from "./types";

const mappingSchema = z.record(
  z.string(),
  z
    .object({
      symbol: z.string().min(1).max(80),
      exchange: z.string().max(80).optional(),
      currency: z.string().max(12).optional(),
    })
    .strict(),
);
export type MarketMapping = z.infer<typeof mappingSchema>;
const seriesSchema = z.object({
  status: z.literal("ok"),
  meta: z.object({
    symbol: z.string(),
    interval: z.literal("1day"),
    exchange: z.string().optional(),
    currency: z.string().optional(),
  }),
  values: z
    .array(
      z.object({
        datetime: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        close: z
          .union([z.string(), z.number()])
          .transform(Number)
          .pipe(z.number().finite().positive()),
      }),
    )
    .min(1),
});
export function marketMappings(
  value = process.env.MARKET_SYMBOL_MAP ?? "{}",
): MarketMapping {
  return mappingSchema.parse(JSON.parse(value));
}
export function parseDailyPrices(
  body: unknown,
  assetId: number,
  mapping: MarketMapping[string],
  now = Date.now(),
): PricePoint[] {
  const p = seriesSchema.parse(body);
  if (p.meta.symbol.toUpperCase() !== mapping.symbol.toUpperCase())
    throw new Error("Provider symbol did not match the requested instrument");
  if (
    mapping.exchange &&
    p.meta.exchange?.toUpperCase() !== mapping.exchange.toUpperCase()
  )
    throw new Error(
      "Provider exchange did not match the configured instrument",
    );
  if (
    mapping.currency &&
    p.meta.currency?.toUpperCase() !== mapping.currency.toUpperCase()
  )
    throw new Error(
      "Provider currency did not match the configured instrument",
    );
  const today = new Date(now).toISOString().slice(0, 10),
    seen = new Set<string>();
  return p.values.flatMap((v) => {
    if (
      !Number.isFinite(Date.parse(v.datetime)) ||
      new Date(v.datetime).toISOString().slice(0, 10) !== v.datetime ||
      v.datetime >= today ||
      Date.parse(v.datetime) < now - 400 * 86400000 ||
      seen.has(v.datetime)
    )
      return [];
    seen.add(v.datetime);
    return [{ assetId, date: v.datetime, close: v.close }];
  });
}
export async function fetchTwelveHistory(
  assetId: number,
  mapping: MarketMapping[string],
  key: string,
  fetcher: typeof fetch = fetch,
  now = Date.now(),
) {
  const url = new URL("https://api.twelvedata.com/time_series");
  url.searchParams.set("symbol", mapping.symbol);
  url.searchParams.set("interval", "1day");
  url.searchParams.set("outputsize", "400");
  url.searchParams.set("timezone", "UTC");
  url.searchParams.set("apikey", key);
  if (mapping.exchange) url.searchParams.set("exchange", mapping.exchange);
  const r = await fetcher(url, {
    signal: AbortSignal.timeout(20000),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`Market provider returned HTTP ${r.status}`);
  const body = await r.json();
  if (body.status === "error")
    throw new Error(
      `Market provider rejected request (${Number(body.code) || "unknown"}); check plan, symbol and request allowance`,
    );
  return parseDailyPrices(body, assetId, mapping, now);
}
export async function refreshMarketHistory(
  assets: Asset[],
  previous: PricePoint[],
  fetcher: typeof fetch = fetch,
  pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)),
) {
  const key = process.env.TWELVE_DATA_API_KEY;
  if (!key)
    return {
      prices: previous,
      errors: ["TWELVE_DATA_API_KEY is not configured"],
      requested: 0,
    };
  const mappings = marketMappings(),
    valid = new Set(assets.map((a) => a.id)),
    entries = Object.entries(mappings);
  if (!entries.length)
    throw new Error(
      "Configure MARKET_SYMBOL_MAP with reviewed Centaur asset IDs and provider instruments",
    );
  if (entries.length > 20)
    throw new Error(
      "At most 20 mapped assets are allowed per refresh to bound API use",
    );
  const prices = new Map(previous.map((p) => [`${p.assetId}:${p.date}`, p])),
    errors: string[] = [];
  for (let i = 0; i < entries.length; i++) {
    const [id, mapping] = entries[i],
      assetId = Number(id);
    if (!Number.isSafeInteger(assetId) || !valid.has(assetId)) {
      errors.push(`Unknown Centaur asset ID ${id}`);
      continue;
    }
    try {
      const rows = await syncDataStep(
        `market:${assetId}:${JSON.stringify(mapping)}`,
        async () => {
          if (i) await pause(8000);
          return fetchTwelveHistory(
            assetId,
            mapping,
            key,
            fetcher,
            Date.parse(syncNow()),
          );
        },
      );
      if (!rows.length)
        throw new Error("No completed daily bars were returned");
      for (const p of rows) prices.set(`${p.assetId}:${p.date}`, p);
    } catch (e) {
      if (durableSync()) throw e;
      errors.push(
        `Asset ${id}: ${e instanceof Error ? e.message : "History unavailable"}`,
      );
    }
  }
  return { prices: [...prices.values()], errors, requested: entries.length };
}
