import { database } from "@/lib/store";
import { environmentIssues } from "@/lib/env-validation";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  if (new URL(request.url).searchParams.get("ready") !== "1")
    return Response.json({ status: "ok" }, { headers });
  try {
    if (
      environmentIssues(process.env, process.env.NODE_ENV === "production")
        .length
    )
      throw Error();
    const db = await database();
    if (!db) throw Error();
    await db.command({ ping: 1 });
    return Response.json({ status: "ready" }, { headers });
  } catch {
    return Response.json({ status: "not_ready" }, { status: 503, headers });
  }
}
