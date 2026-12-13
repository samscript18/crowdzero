import { verifySignature } from "@/lib/security";
import { claimWebhook } from "@/lib/store";
export async function POST(r: Request) {
  const raw = await r.text();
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
    const fresh = await claimWebhook(body.id, body);
    return Response.json({ received: true, duplicate: !fresh, queued: fresh });
  } catch {
    return Response.json(
      { error: "Unable to queue delivery" },
      { status: 503 },
    );
  }
}
