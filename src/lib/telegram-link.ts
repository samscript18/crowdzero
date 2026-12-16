import { createHash } from "node:crypto";
import { database } from "./store";
export async function redeemTelegramLink(
  token: string,
  chatId: string,
  loadDatabase: typeof database = database,
) {
  if (!/^(?:[a-f0-9]{48}|[a-f0-9]{64})$/.test(token)) return false;
  const db = await loadDatabase();
  if (!db) return false;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const record = await db
    .collection("telegramLinkTokens")
    .findOneAndDelete({ tokenHash, expiresAt: { $gt: new Date() } });
  if (!record) return false;
  try {
    await db
      .collection("telegramLinks")
      .insertOne({ userId: record.userId, chatId, linkedAt: new Date() });
    await synchronizeTelegramPreferences(db, record.userId);
    return true;
  } catch {
    return false;
  }
}

export async function synchronizeTelegramPreferences(
  db: import("mongodb").Db,
  userId: string,
) {
  const link = await db.collection("telegramLinks").findOne({ userId });
  if (!link) return;
  const [preferences, follows, lists] = await Promise.all([
    db.collection("personal_preferences").findOne({ userId, id: "default" }),
    db.collection("personal_following").find({ userId }).toArray(),
    db.collection("personal_watchlists").find({ userId }).toArray(),
  ]);
  const traderIds = new Set(follows.map((f) => Number(f.id))),
    assetIds = new Set<number>(),
    themes = new Set<string>();
  for (const list of lists)
    for (const entry of list.entries || []) {
      if (entry.type === "trader") traderIds.add(Number(entry.id));
      if (entry.type === "asset") assetIds.add(Number(entry.id));
      if (entry.type === "theme") themes.add(entry.id);
    }
  await db.collection("subscriptions").updateOne(
    { chatId: link.chatId },
    {
      $set: {
        active: false,
        traderIds: [...traderIds],
        assetIds: [...assetIds],
        themes: [...themes],
        accountLinked: true,
      },
      $setOnInsert: { chatId: link.chatId, token: crypto.randomUUID() },
    },
    { upsert: true },
  );
}

export async function setLinkedTelegramEnabled(
  chatId: string,
  enabled: boolean,
) {
  const db = await database();
  if (!db) return;
  const link = await db.collection("telegramLinks").findOne({ chatId });
  if (!link) return;
  await db.collection("personal_preferences").updateOne(
    { userId: link.userId, id: "default" },
    {
      $set: { telegram: enabled, updatedAt: new Date() },
      $setOnInsert: {
        userId: link.userId,
        id: "default",
        timezone: "UTC",
        inApp: true,
        email: false,
        frequency: "immediate",
        minimumReputation: 0,
        minimumDivergence: 0,
        quietStart: "22:00",
        quietEnd: "07:00",
      },
    },
    { upsert: true },
  );
}
