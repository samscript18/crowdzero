import { inngest, backgroundJobsEnabled } from "@/inngest/client";
import {
  requireCentaurPermission,
  CentaurPermissionError,
} from "@/lib/centaur-permission";
import { boundedText } from "@/lib/request-body";
import { verifySignature } from "@/lib/security";
import { claimWebhook } from "@/lib/store";
export async function POST(r: Request) {
  if (!r.headers.get("centaur-signature"))
    return Response.json({ error: "Invalid signature" }, { status: 401 });
  try {
    requireCentaurPermission("ingest");
  } catch {
    return Response.json(
      { error: "Centaur data-use permission does not permit this operation" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  let raw: string;
  try {
    raw = await boundedText(r, 2000000);
  } catch {
    return Response.json({ error: "Payload too large" }, { status: 413 });
  }
  if (raw.length > 2000000)
    return Response.json({ error: "Payload too large" }, { status: 413 });
  if (
    !verifySignature(
      r.headers.get("centaur-signature") ?? "",
      raw,
      process.env.CENTAUR_WEBHOOK_SECRET ?? "",
    )
  )
    return Response.json({ error: "Invalid signature" }, { status: 401 });
  try {
    const body = JSON.parse(raw);
    if (typeof body.id !== "string" || typeof body.type !== "string")
      return Response.json({ error: "Invalid envelope" }, { status: 400 });
    if (body.test) return Response.json({ received: true, test: true });
    requireCentaurPermission("ingest");
    const fresh = await claimWebhook(body.id, body);
    if (fresh && backgroundJobsEnabled()) {
      try {
        await inngest.send({
          id: `centaur-webhook:${body.id}`,
          name: "crowdzero/sync.requested",
          data: {},
        });
      } catch {
        /* Receipt is durable in MongoDB; the scheduled scan will recover it. */
      }
    }
    return Response.json({ received: true, duplicate: !fresh, queued: fresh });
  } catch (error) {
    if (error instanceof CentaurPermissionError)
      return Response.json(
        { error: error.message },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    return Response.json(
      { error: "Unable to queue delivery" },
      { status: 503 },
    );
  }
}
