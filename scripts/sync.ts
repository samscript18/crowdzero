import { syncData } from "../src/lib/service";
try {
  const raw = await syncData(process.argv.includes("--full"));
  console.log(
    JSON.stringify(
      {
        syncedAt: raw.syncedAt,
        traders: raw.traders.length,
        events: raw.events.length,
        positions: raw.positions.length,
        coverage: raw.coverage,
      },
      null,
      2,
    ),
  );
  process.exit(0);
} catch (e) {
  console.error(e instanceof Error ? e.message : "Sync failed");
  process.exit(1);
}
