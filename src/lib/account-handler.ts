import { centaurPermission } from "./centaur-permission";
import { boundedJson } from "@/lib/request-body";
import { sameOrigin, userAccess } from "@/lib/user-access";
import { createHash, randomBytes } from "node:crypto";
const personal = [
  "personal_following",
  "personal_watchlists",
  "personal_saved",
  "personal_preferences",
  "personal_notifications",
  "personalScoreSnapshots",
  "termsAcceptances",
  "telegramLinks",
  "telegramLinkTokens",
  "accountSecurityEvents",
];
export function createAccountHandler(access: typeof userAccess = userAccess) {
  return async function handler(
    request: Request,
    { params }: { params: Promise<{ action: string }> },
  ) {
    try {
      const { action } = await params;
      const { user, session, db, service } = await access(true);
      const context = await service.$context;
      if (request.method === "GET" && action === "export") {
        const profile = {
          id: user.id,
          name: user.name,
          email: user.email,
          createdAt: user.createdAt,
        };
        async function* exported() {
          yield JSON.stringify({ profile }).slice(0, -1);
          for (const name of personal) {
            if (
              name === "telegramLinkTokens" ||
              (name === "personalScoreSnapshots" &&
                !centaurPermission("distribute"))
            )
              continue;
            yield "," + JSON.stringify(name) + ":[";
            let first = true;
            for await (const row of db
              .collection(name)
              .find(
                { userId: user.id },
                { projection: { _id: 0, token: 0, tokenHash: 0 } },
              )
              .batchSize(100)) {
              const record =
                !centaurPermission("distribute") &&
                (name === "personal_saved" ||
                  (name === "personal_notifications" &&
                    row.kind !== "security"))
                  ? {
                      id: row.id,
                      userId: row.userId,
                      createdAt: row.createdAt,
                      readAt: row.readAt,
                    }
                  : row;
              yield (first ? "" : ",") + JSON.stringify(record);
              first = false;
            }
            yield "]";
          }
          yield "}";
        }
        const iterator = exported(),
          encoder = new TextEncoder();
        const stream = new ReadableStream<Uint8Array>({
          async pull(controller) {
            try {
              const item = await iterator.next();
              if (item.done) controller.close();
              else controller.enqueue(encoder.encode(item.value));
            } catch (error) {
              controller.error(error);
            }
          },
          async cancel() {
            await iterator.return();
          },
        });
        return new Response(stream, {
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "private, no-store",
            "Content-Disposition":
              'attachment; filename="crowdzero-account.json"',
          },
        });
      }
      if (request.method === "GET" && action === "sessions") {
        const sessions = await service.api.listSessions({
          headers: request.headers,
        });
        return Response.json(
          sessions.map((s) => ({
            id: s.id,
            createdAt: s.createdAt,
            expiresAt: s.expiresAt,
            current: s.id === session.session.id,
          })),
          { headers: { "Cache-Control": "private, no-store" } },
        );
      }
      if (request.method !== "POST")
        return Response.json({ error: "Not found" }, { status: 404 });
      sameOrigin(request);
      if (action === "revoke-sessions") {
        await service.api.revokeOtherSessions({ headers: request.headers });
        return Response.json({ ok: true });
      }
      if (action === "telegram-link") {
        if (!process.env.TELEGRAM_BOT_USERNAME) throw Error("UNAVAILABLE");
        const token = randomBytes(32).toString("hex"),
          tokenHash = createHash("sha256").update(token).digest("hex");
        await db
          .collection("telegramLinkTokens")
          .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
        await db
          .collection("telegramLinks")
          .createIndex({ userId: 1 }, { unique: true });
        await db
          .collection("telegramLinks")
          .createIndex({ chatId: 1 }, { unique: true });
        await db
          .collection("telegramLinkTokens")
          .deleteMany({ userId: user.id });
        await db.collection("telegramLinkTokens").insertOne({
          userId: user.id,
          tokenHash,
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        });
        return Response.json(
          {
            url: `https://t.me/${process.env.TELEGRAM_BOT_USERNAME}?start=link_${token}`,
            expiresIn: 600,
          },
          { headers: { "Cache-Control": "private, no-store" } },
        );
      }
      if (action === "telegram-disconnect") {
        const link = await db
          .collection("telegramLinks")
          .findOneAndDelete({ userId: user.id });
        await db
          .collection("telegramLinkTokens")
          .deleteMany({ userId: user.id });
        if (link)
          await db
            .collection("subscriptions")
            .updateOne({ chatId: link.chatId }, { $set: { active: false } });
        return Response.json({ ok: true });
      }
      if (action === "delete") {
        const body = await boundedJson(request);
        if (body.confirm !== "DELETE MY ACCOUNT") throw Error("INVALID");
        if (
          Date.now() - new Date(session.session.createdAt).getTime() >
          5 * 60 * 1000
        )
          return Response.json(
            { error: "Sign in again before deleting your account" },
            { status: 403 },
          );
        const link = await db
          .collection("telegramLinks")
          .findOne({ userId: user.id });
        if (link)
          await db
            .collection("subscriptions")
            .deleteMany({ chatId: link.chatId });
        await context.internalAdapter.deleteUserSessions(user.id);
        for (const name of personal)
          await db.collection(name).deleteMany({ userId: user.id });
        await context.internalAdapter.deleteUser(user.id);
        return Response.json({ ok: true });
      }
      return Response.json({ error: "Not found" }, { status: 404 });
    } catch {
      return Response.json(
        { error: "Account action unavailable" },
        { status: 403, headers: { "Cache-Control": "private, no-store" } },
      );
    }
  };
}
