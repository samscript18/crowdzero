import { CentaurPermissionError } from "@/lib/centaur-permission";
import { authorized } from "@/lib/security";
import { syncData } from "@/lib/service";
import { publishAlerts } from "@/lib/integrations";
export const maxDuration = 300;
export async function GET(r: Request) {
  if (!authorized(r, "cron"))
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const raw = await syncData();
    const channels = await publishAlerts();
    return Response.json({ syncedAt: raw.syncedAt, channels });
  } catch (e) {
    if (e instanceof CentaurPermissionError)
      return Response.json(
        { error: e.message },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    return Response.json(
      { error: e instanceof Error ? e.message : "Job failed" },
      { status: 503 },
    );
  }
}
