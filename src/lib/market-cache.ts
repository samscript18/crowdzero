import {
  centaurPermission,
  requireCentaurPermission,
} from "./centaur-permission";
import { createHash } from "node:crypto";
import { database } from "./store";
import { marketMappings, refreshMarketHistory } from "./market-data";
import type { Asset, PricePoint } from "./types";
export async function cachedMarketHistory(
  assets: Asset[],
  previous: PricePoint[],
) {
  requireCentaurPermission("analyze");
  if (!centaurPermission("store") || !centaurPermission("ingest"))
    return { prices: previous, errors: [], requested: 0 };
  const mappings = marketMappings(),
    signature = createHash("sha256")
      .update(JSON.stringify(Object.entries(mappings).sort()))
      .digest("hex"),
    day = new Date().toISOString().slice(0, 10),
    db = await database();
  const cached = await db
    ?.collection("market_cache")
    .findOne({ _id: "twelve-data" as never, signature, day });
  if (cached && Array.isArray(cached.prices)) {
    const prices = new Map(previous.map((p) => [`${p.assetId}:${p.date}`, p]));
    for (const p of cached.prices as PricePoint[])
      prices.set(`${p.assetId}:${p.date}`, p);
    return { prices: [...prices.values()], errors: [], requested: 0 };
  }
  const result = await refreshMarketHistory(assets, previous);
  if (!result.errors.length && result.requested && db)
    await db
      .collection("market_cache")
      .updateOne(
        { _id: "twelve-data" as never },
        { $set: { signature, day, prices: result.prices } },
        { upsert: true },
      );
  return result;
}
