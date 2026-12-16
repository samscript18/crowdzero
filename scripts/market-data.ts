import { acquireLock, readRaw, saveMarketPrices } from "../src/lib/store";
import { refreshMarketHistory, marketMappings } from "../src/lib/market-data";
import { materialize } from "../src/lib/materialized";
const preview = !process.argv.includes("--apply");
try {
  const mappings = marketMappings();
  if (preview) {
    console.log(
      JSON.stringify(
        {
          mode: "preview",
          provider: "Twelve Data",
          credentialConfigured: !!process.env.TWELVE_DATA_API_KEY,
          mappings,
          applyCommand: "npm run market-data -- --apply",
        },
        null,
        2,
      ),
    );
    process.exit(0);
  }
  if (!process.env.TWELVE_DATA_API_KEY)
    throw new Error("Add TWELVE_DATA_API_KEY to .env.local first");
  const unlock = await acquireLock("centaur-sync", 3600);
  try {
    const raw = await readRaw(),
      result = await refreshMarketHistory(raw.assets, raw.prices);
    raw.prices = result.prices;
    raw.coverage = [
      ...raw.coverage.filter(
        (c) => c.resource !== "prices" && c.resource !== "market-provider",
      ),
      ...(result.errors.length
        ? [
            {
              resource: "market-provider",
              complete: false,
              rows: result.prices.length,
              error: result.errors.join("; "),
            },
          ]
        : []),
      {
        resource: "prices",
        complete: result.requested > 0 && !result.errors.length,
        rows: result.prices.length,
        ...(result.errors.length ? { error: result.errors.join("; ") } : {}),
      },
    ];
    await saveMarketPrices(raw.prices, raw.coverage);
    await materialize(raw);
    console.log(
      JSON.stringify({
        rows: result.prices.length,
        requested: result.requested,
        errors: result.errors,
      }),
    );
    if (result.errors.length) process.exitCode = 1;
  } finally {
    await unlock();
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : "Market refresh failed");
  process.exitCode = 1;
} finally {
  const { closeDatabase } = await import("../src/lib/store");
  await closeDatabase();
}
