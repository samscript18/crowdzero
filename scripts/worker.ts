import { requireCentaurPermission } from "../src/lib/centaur-permission";
import { deliverPersonalNotifications } from "../src/lib/personal-notifications";
import { syncData } from "../src/lib/service";
import { database } from "../src/lib/store";
import { publishAlerts } from "../src/lib/integrations";
import { runWorkerCycle } from "../src/lib/worker-cycle";
if (process.env.BACKGROUND_JOBS_ENABLED === "true")
  throw Error(
    "Inngest scheduling is enabled. Run only one background scheduler.",
  );
requireCentaurPermission("ingest");
let stopped = false;
process.on("SIGTERM", () => {
  stopped = true;
});
process.on("SIGINT", () => {
  stopped = true;
});
let last = 0,
  lastFull = 0;
console.log(
  "CROWDZERO worker started: hourly sync, delivery checks every minute",
);
while (!stopped) {
  try {
    const db = await database();
    if (!db) throw Error("The worker requires MongoDB");
    const queued = await db
      .collection("webhooks")
      .findOne({ status: "queued" });
    const due = Date.now() - last > 3600000;
    await runWorkerCycle({
      ...(queued || due
        ? {
            sync: async () => {
              const began = new Date(),
                full = Date.now() - lastFull > 86400000;
              const result = await syncData(full);
              if (full) lastFull = Date.now();
              last = Date.now();
              await db
                .collection("webhooks")
                .updateMany(
                  { status: "queued", receivedAt: { $lte: began } },
                  { $set: { status: "processed", processedAt: new Date() } },
                );
              console.log("Sync complete", result.syncedAt);
              return result;
            },
          }
        : {}),
      personal: () =>
        deliverPersonalNotifications({
          maxAttempts: 4,
          deadline: Date.now() + 120000,
        }),
      publish: () =>
        publishAlerts({ maxAttempts: 4, deadline: Date.now() + 120000 }),
      reportError: (job, error) =>
        console.error(
          `${job}: ${error instanceof Error ? error.message : "Job failed"}`,
        ),
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Worker failed");
  }
  // Short waits let Ctrl+C and termination stop the worker promptly.
  for (let second = 0; second < 60 && !stopped; second++)
    await new Promise((resolve) => setTimeout(resolve, 1000));
}
process.exit(0);
