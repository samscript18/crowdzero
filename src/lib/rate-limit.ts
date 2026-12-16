import { createHash } from "node:crypto";
import { database } from "./store";

type Bucket = { count: number; expiresAt: number };
const buckets = new Map<string, Bucket>();

export function consumeLocalRateLimit(
  key: string,
  limit: number,
  now = Date.now(),
  store = buckets,
) {
  const current = store.get(key);
  if (store.size > 10_000)
    for (const [storedKey, bucket] of store)
      if (bucket.expiresAt <= now) store.delete(storedKey);
  if (!current || current.expiresAt <= now) {
    store.set(key, { count: 1, expiresAt: now + 60_000 });
    return { allowed: true, remaining: limit - 1, retryAfter: 60 };
  }
  if (current.count >= limit)
    return {
      allowed: false,
      remaining: 0,
      retryAfter: Math.max(1, Math.ceil((current.expiresAt - now) / 1000)),
    };
  current.count++;
  return { allowed: true, remaining: limit - current.count, retryAfter: 0 };
}

export async function rateLimit(
  request: Request,
  scope: string,
  limit = 60,
): Promise<{ allowed: boolean; remaining: number; retryAfter: number }> {
  const forwarded = request.headers
    .get("x-forwarded-for")
    ?.split(",")[0]
    ?.trim();
  const address = request.headers.get("x-real-ip") ?? forwarded ?? "unknown";
  const key = createHash("sha256").update(`${scope}:${address}`).digest("hex");
  const db = await database();
  if (!db) return consumeLocalRateLimit(key, limit);
  const now = new Date();
  const col = db.collection("api_rate_limits");
  await col.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  const windowStart = new Date(Math.floor(now.getTime() / 60_000) * 60_000);
  const id = `${scope}:${key}:${windowStart.toISOString()}`;
  let doc;
  try {
    doc = await col.findOneAndUpdate(
      { _id: id as never },
      {
        $inc: { count: 1 },
        $setOnInsert: { expiresAt: new Date(windowStart.getTime() + 120_000) },
      },
      { upsert: true, returnDocument: "after" },
    );
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error;
    doc = await col.findOneAndUpdate(
      { _id: id as never },
      { $inc: { count: 1 } },
      { returnDocument: "after" },
    );
  }
  const count = Number(doc?.count ?? 0);
  return {
    allowed: count <= limit,
    remaining: Math.max(0, limit - count),
    retryAfter: Math.max(
      1,
      Math.ceil((windowStart.getTime() + 60_000 - now.getTime()) / 1000),
    ),
  };
}
