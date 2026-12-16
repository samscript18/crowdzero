import { requireCentaurPermission } from "../src/lib/centaur-permission";
import { connectionStatus } from "../src/lib/connection-status";
import { database, closeDatabase } from "../src/lib/store";
const live = process.argv.includes("--live"),
  status = connectionStatus(),
  checks: { service: string; status: string }[] = [];
const check = async (service: string, fn: () => Promise<void>) => {
  try {
    await fn();
    checks.push({ service, status: "verified" });
  } catch {
    checks.push({
      service,
      status: "failed; check credentials, permissions and network access",
    });
  }
};
if (live) {
  if (status.mongodb)
    await check("MongoDB", async () => {
      const db = await database();
      await db!.command({ ping: 1 });
    });
  if (status.centaur)
    await check("Centaur", async () => {
      requireCentaurPermission("ingest");
      const r = await fetch("https://api.centaur.io/v2/traders?limit=1", {
        headers: { "x-api-key": process.env.CENTAUR_API_KEY! },
        signal: AbortSignal.timeout(15000),
      });
      if (!r.ok) throw new Error("Rejected");
    });
  if (status.telegram.token)
    await check("Telegram bot identity", async () => {
      const r = await fetch(
        `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/getMe`,
        { signal: AbortSignal.timeout(15000) },
      );
      if (!r.ok || !(await r.json()).ok) throw new Error("Rejected");
    });
  if (status.x.userToken)
    await check("X user identity", async () => {
      const r = await fetch("https://api.x.com/2/users/me", {
        headers: {
          authorization: `Bearer ${process.env.X_USER_ACCESS_TOKEN ?? process.env.X_BEARER_TOKEN}`,
        },
        signal: AbortSignal.timeout(15000),
      });
      if (!r.ok) throw new Error("Rejected");
    });
}
console.log(
  JSON.stringify(
    {
      mode: live ? "read-only live checks" : "configuration only",
      configuration: status,
      checks,
    },
    null,
    2,
  ),
);
await closeDatabase();
if (checks.some((c) => c.status !== "verified")) process.exitCode = 1;
