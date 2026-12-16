import { createHash } from "node:crypto";
import { database } from "./store";
export async function redeemTelegramLink(
  token: string,
  chatId: string,
  loadDatabase: typeof database = database,
) {
  if (!/^[a-f0-9]{64}$/.test(token)) return false;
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
    return true;
  } catch {
    return false;
  }
}
