import { requireCentaurPermission } from "../src/lib/centaur-permission";
import { deliverPersonalNotifications } from "../src/lib/personal-notifications";
import { syncData } from "../src/lib/service";
import { database } from "../src/lib/store";
import { publishAlerts } from "../src/lib/integrations";
requireCentaurPermission("ingest");
let stopped = false;
process.on("SIGTERM", () => {
  stopped = true;
});
process.on("SIGINT", () => {
  stopped = true;
});
let last = 0;
let lastFull = 0;
console.log("CROWDZERO worker started");
while (!stopped) {
  try {
    const db = await database(),
      queued = db
        ? await db.collection("webhooks").findOne({ status: "queued" })
        : null;
    const due = Date.now() - last > 3600000;
    if (queued || due) {
      const began = new Date();
      const full = Date.now() - lastFull > 86400000;
      await syncData(full);
      if (full) lastFull = Date.now();
      last = Date.now();
      if (db)
        await db
          .collection("webhooks")
          .updateMany(
            { status: "queued", receivedAt: { $lte: began } },
            { $set: { status: "processed", processedAt: new Date() } },
          );
      await deliverPersonalNotifications();
      await publishAlerts();
      console.log("Sync complete", new Date().toISOString());
    }
  } catch (e) {
    console.error(e instanceof Error ? e.message : "Worker failed");
  }
  await new Promise((r) => setTimeout(r, 15000));
}
process.exit(0);
