import type { Db } from "mongodb";
import type { Alert } from "./types";
import { publishXPost, XAmbiguousError, type XPublisher } from "./x-api";
import { requireCentaurPermission } from "./centaur-permission";
export async function deliverXOnce(
  db: Db,
  alert: Alert,
  options: XPublisher,
  input: Parameters<typeof publishXPost>[1],
  send = publishXPost,
) {
  requireCentaurPermission("publish");
  const records = db.collection("x_publications");
  await records.createIndex({ alertId: 1 }, { unique: true });
  try {
    await records.insertOne({
      alertId: alert.id,
      status: "ready",
      attempts: 0,
    });
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error;
  }
  const existing = await records.findOne({ alertId: alert.id });
  if (existing?.status === "sent")
    return alert.deliveries?.x?.status === "sent"
      ? ({ status: "blocked" } as const)
      : ({
          status: "sent",
          postId: existing.postId,
          at: existing.updatedAt?.toISOString(),
          recovered: true,
        } as const);
  // Preserve records written before durable claims were introduced, including uncertainty.
  if (
    ["sent", "sending", "unknown", "failed"].includes(
      alert.deliveries?.x?.status || "",
    )
  )
    return { status: "blocked" } as const;
  const claim = await records.findOneAndUpdate(
    {
      alertId: alert.id,
      status: { $in: ["ready", "rate_limited"] },
      $or: [{ retryAt: { $exists: false } }, { retryAt: { $lte: new Date() } }],
    },
    {
      $set: { status: "sending", updatedAt: new Date() },
      $inc: { attempts: 1 },
    },
    { returnDocument: "after" },
  );
  if (!claim) return { status: "blocked" } as const;
  try {
    const result = await send(options, input);
    try {
      const recorded = await records.updateOne(
        { alertId: alert.id, status: "sending" },
        {
          $set: {
            status: result.status,
            updatedAt: new Date(),
            ...(result.status === "sent"
              ? { postId: result.postId }
              : { retryAt: new Date(Date.now() + result.retryAfter * 1000) }),
          },
        },
      );
      if (recorded.modifiedCount !== 1)
        throw new XAmbiguousError("X result was not durably recorded");
    } catch {
      throw new XAmbiguousError(
        "X result persistence failed; reconcile before retrying",
      );
    }
    return result;
  } catch (error) {
    await records
      .updateOne(
        { alertId: alert.id, status: "sending" },
        {
          $set: {
            status: error instanceof XAmbiguousError ? "unknown" : "failed",
            updatedAt: new Date(),
          },
        },
      )
      .catch(() => {});
    throw error;
  }
}
