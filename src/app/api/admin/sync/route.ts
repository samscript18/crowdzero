import { CentaurPermissionError } from "@/lib/centaur-permission";
import { authorized } from "@/lib/security";
import { syncData } from "@/lib/service";
export const maxDuration = 300;
export async function POST(r: Request) {
  if (!authorized(r))
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const data = await syncData(
      new URL(r.url).searchParams.get("full") === "true",
    );
    return Response.json({ syncedAt: data.syncedAt, coverage: data.coverage });
  } catch (e) {
    if (e instanceof CentaurPermissionError)
      return Response.json(
        { error: e.message },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    return Response.json(
      { error: e instanceof Error ? e.message : "Sync failed" },
      { status: 503 },
    );
  }
}
