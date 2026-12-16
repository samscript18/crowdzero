import { isDatabaseFailure } from "./workspace-state";
import {
  requireCentaurPermission,
  centaurPermission,
  CentaurPermissionError,
} from "./centaur-permission";
import { synchronizeTelegramPreferences } from "./telegram-link";
import { refreshUserNotifications } from "./personal-notifications";
import { boundedJson } from "./request-body";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { sameOrigin, userAccess } from "@/lib/user-access";
import { analyze } from "@/lib/service";
import { exposure } from "@/lib/engines";
const resources = [
  "following",
  "watchlists",
  "saved",
  "notifications",
  "preferences",
  "terms",
  "exposure",
  "profile",
  "summary",
];
const noStore = { "Cache-Control": "private, no-store" };
export function createUserHandler(
  access: typeof userAccess = userAccess,
  analyzeData: typeof analyze = analyze,
) {
  return async function handle(
    request: Request,
    { params }: { params: Promise<{ resource: string }> },
  ) {
    try {
      const { resource } = await params;
      if (!resources.includes(resource))
        return Response.json({ error: "Not found" }, { status: 404 });
      const { user, db, service } = await access(
        ["terms", "profile"].includes(resource),
      );
      const userId = user.id;
      if (
        ["following", "watchlists", "saved", "exposure", "summary"].includes(
          resource,
        ) &&
        request.method !== "DELETE"
      ) {
        requireCentaurPermission("distribute");
        if (request.method !== "GET") requireCentaurPermission("store");
      }
      if (request.method !== "GET") sameOrigin(request);
      const collection = db.collection("personal_" + resource);
      await collection.createIndex({ userId: 1, id: 1 }, { unique: true });
      if (resource === "notifications")
        await collection.createIndex({ userId: 1, createdAt: -1, id: -1 });
      if (request.method === "GET") {
        if (resource === "summary") {
          const [follows, lists, saved, notifications] = await Promise.all(
            ["following", "watchlists", "saved", "notifications"].map((name) =>
              db
                .collection("personal_" + name)
                .find({ userId }, { projection: { _id: 0, userId: 0 } })
                .limit(100)
                .toArray(),
            ),
          );
          const ids = new Set(follows.map((f) => Number(f.id))),
            assets = new Set<number>(),
            themes = new Set<string>();
          for (const list of lists)
            for (const entry of list.entries || []) {
              if (entry.type === "trader") ids.add(Number(entry.id));
              if (entry.type === "asset") assets.add(Number(entry.id));
              if (entry.type === "theme") themes.add(entry.id);
            }
          const summaryWindow = z
            .enum(["1D", "7D", "30D"])
            .catch("7D")
            .parse(new URL(request.url).searchParams.get("window") || "7D");
          const analysis = await analyzeData(summaryWindow);
          const findings = analysis.findings
            .filter(
              (f) =>
                f.traderIds.some((id) => ids.has(id)) ||
                (f.assetId && assets.has(f.assetId)) ||
                (f.theme && themes.has(f.theme)),
            )
            .slice(0, 10);
          return Response.json(
            {
              follows,
              watchlists: lists,
              saved,
              notifications,
              findings,
              exposure: exposure(analysis.raw, analysis.reputations, [...ids]),
            },
            { headers: noStore },
          );
        }
        if (resource === "profile")
          return Response.json(
            {
              id: user.id,
              role:
                (user as { role?: string }).role === "ADMIN" ? "ADMIN" : "USER",
              name: user.name,
              email: user.email,
              createdAt: user.createdAt,
              termsAccepted: !!(await db
                .collection("termsAcceptances")
                .findOne({ userId: user.id, version: "2026-12-16" })),
              telegramConnected: !!(await db
                .collection("telegramLinks")
                .findOne({ userId: user.id })),
              image: user.image,
              provider: (
                await (
                  await service.$context
                ).internalAdapter.findAccounts(user.id)
              )[0]?.providerId,
            },
            { headers: noStore },
          );
        if (resource === "exposure") {
          const follows = await db
            .collection("personal_following")
            .find({ userId })
            .toArray();
          const a = await analyzeData();
          const ids = follows.map((f) => Number(f.id));
          const lists = await db
            .collection("personal_watchlists")
            .find({ userId })
            .limit(100)
            .toArray();
          const traderIds = new Set(ids),
            assetIds = new Set<number>();
          for (const list of lists)
            for (const entry of list.entries || []) {
              if (entry.type === "trader") traderIds.add(Number(entry.id));
              if (entry.type === "asset") assetIds.add(Number(entry.id));
              if (entry.type === "theme")
                for (const id of a.exposure.find((t) => t.theme === entry.id)
                  ?.assets || [])
                  assetIds.add(id);
            }
          const positions = a.raw.openPositions.filter(
            (p) => traderIds.has(p.traderId) || assetIds.has(p.assetId),
          );
          const relevantAssets = new Set(positions.map((p) => p.assetId));
          return Response.json(
            {
              followedTraders: ids.length,
              themes: exposure(
                { ...a.raw, openPositions: positions },
                a.reputations,
              ),
              relevantPositions: positions.length,
              correlations: a.correlations.filter(
                (c) => relevantAssets.has(c.a) && relevantAssets.has(c.b),
              ),
              assetClasses: a.raw.assets
                .filter((asset) => relevantAssets.has(asset.id))
                .reduce<Record<string, number>>((result, asset) => {
                  result[asset.resolvedAssetClass] =
                    (result[asset.resolvedAssetClass] || 0) +
                    positions.filter((p) => p.assetId === asset.id).length;
                  return result;
                }, {}),
              unit: "counts of positions",
            },
            { headers: noStore },
          );
        }
        const queryParams = new URL(request.url).searchParams;
        if (
          resource === "notifications" &&
          queryParams.get("refresh") !== "false" &&
          !queryParams.has("cursor") &&
          centaurPermission("distribute") &&
          centaurPermission("store")
        )
          await refreshUserNotifications(db, userId, analyzeData);
        const cursor = queryParams.get("cursor");
        const requestedId = resource === "saved" ? queryParams.get("id") : null;
        const limit = z.coerce
          .number()
          .int()
          .min(1)
          .max(50)
          .catch(50)
          .parse(queryParams.get("limit") || 50);
        const ownerFilter = {
          userId,
          ...(requestedId ? { id: requestedId } : {}),
          ...(resource === "notifications" ? { inApp: { $ne: false } } : {}),
          ...(resource === "notifications" && !centaurPermission("distribute")
            ? { kind: "security" }
            : {}),
        };
        const notificationFilter =
          resource === "notifications" && queryParams.get("status") === "unread"
            ? { readAt: null }
            : {};
        // Keep the ID cursor contract, but follow the same chronological order
        // as the inbox. IDs break ties when notifications share a timestamp.
        let cursorFilter: Record<string, unknown> = cursor
          ? { id: { $gt: cursor } }
          : {};
        if (resource === "notifications" && cursor) {
          const anchor = await collection.findOne({
            ...ownerFilter,
            id: cursor,
          });
          if (!anchor)
            return Response.json(
              { error: "Notification page expired. Refresh your inbox." },
              { status: 400, headers: noStore },
            );
          cursorFilter = anchor.createdAt
            ? {
                $or: [
                  { createdAt: { $lt: anchor.createdAt } },
                  { createdAt: anchor.createdAt, id: { $lt: cursor } },
                  { createdAt: null },
                ],
              }
            : { createdAt: null, id: { $lt: cursor } };
        }
        const query = {
          ...ownerFilter,
          ...notificationFilter,
          ...cursorFilter,
        };
        const rows = await collection
          .find(query, { projection: { _id: 0, userId: 0 } })
          .sort(
            resource === "notifications"
              ? { createdAt: -1, id: -1 }
              : { id: 1 },
          )
          .limit(limit + 1)
          .toArray();
        let display = rows;
        // Follow controls need only the saved IDs, not a full analytics read.
        // Ownership and source-permission checks above still apply.
        if (
          resource === "saved" ||
          (resource === "following" && queryParams.get("view") !== "ids")
        ) {
          const a = await analyzeData();
          display = rows.map((row) => {
            if (resource === "following") {
              const rep = a.reputations.find(
                  (r) => String(r.traderId) === row.id,
                ),
                trader = a.raw.traders.find((t) => String(t.id) === row.id);
              return {
                ...row,
                name: trader?.name,
                avatarUrl: trader?.avatarUrl,
                score: rep?.score,
                calls: rep?.calls,
                integrity: rep?.integrity,
              };
            }
            const report = [...a.findings, ...a.alerts].find(
              (f) => f.id === row.id,
            );
            return {
              ...row,
              title: row.context?.title || report?.title,
              summary: row.context?.summary || report?.summary,
              reportedAt: row.context?.at || report?.at,
            };
          });
        }
        return Response.json(
          {
            rows: display.filter((row) => row.inApp !== false).slice(0, limit),
            next: rows.length > limit ? rows[limit - 1].id : null,
            ...(resource === "notifications"
              ? {
                  total: await collection.countDocuments(ownerFilter),
                  unread: await collection.countDocuments({
                    ...ownerFilter,
                    readAt: null,
                    inApp: { $ne: false },
                  }),
                }
              : {}),
          },
          { headers: noStore },
        );
      }
      const body = await boundedJson(request);
      if (resource === "terms") {
        if (body.accept !== true) throw new Error("INVALID");
        await db.collection("termsAcceptances").updateOne(
          { userId, version: "2026-12-16" },
          {
            $setOnInsert: {
              userId,
              version: "2026-12-16",
              documents: ["terms", "privacy"],
              acceptedAt: new Date(),
            },
          },
          { upsert: true },
        );
        return Response.json({ ok: true }, { headers: noStore });
      }
      if (resource === "profile") {
        const name = z.string().trim().min(1).max(100).parse(body.name);
        await (
          await service.$context
        ).internalAdapter.updateUser(userId, { name });
      } else if (resource === "following" || resource === "saved") {
        const id = z.string().min(1).max(200).parse(body.id);
        if (request.method === "DELETE")
          await collection.deleteOne({ userId, id });
        else {
          const a = await analyzeData();
          if (
            resource === "following"
              ? !a.raw.traders.some((t) => String(t.id) === id)
              : ![...a.findings, ...a.alerts].some((f) => f.id === id)
          )
            throw new Error("INVALID");
          const report =
            resource === "saved"
              ? [...a.findings, ...a.alerts].find((f) => f.id === id)
              : undefined;
          await collection.updateOne(
            { userId, id },
            {
              $setOnInsert: {
                userId,
                id,
                createdAt: new Date(),
                ...(report
                  ? {
                      context: {
                        title: report.title,
                        summary: report.summary,
                        at: report.at,
                      },
                    }
                  : {}),
              },
            },
            { upsert: true },
          );
        }
      } else if (resource === "watchlists") {
        const id = body.id ? z.string().uuid().parse(body.id) : randomUUID();
        if (request.method === "DELETE")
          await collection.deleteOne({ userId, id });
        else {
          const name = z.string().trim().min(1).max(80).parse(body.name);
          const entries = z
            .array(
              z.object({
                type: z.enum(["trader", "asset", "theme"]),
                id: z.string().min(1).max(120),
              }),
            )
            .max(100)
            .parse(body.entries || []);
          const a = await analyzeData();
          for (const e of entries) {
            if (
              (e.type === "trader" &&
                !a.raw.traders.some((t) => String(t.id) === e.id)) ||
              (e.type === "asset" &&
                !a.raw.assets.some((t) => String(t.id) === e.id)) ||
              (e.type === "theme" && !a.exposure.some((t) => t.theme === e.id))
            )
              throw new Error("INVALID");
          }
          const unique = [
            ...new Map(entries.map((e) => [e.type + ":" + e.id, e])).values(),
          ];
          await collection.updateOne(
            { userId, id },
            {
              $set: { name, entries: unique, updatedAt: new Date() },
              $setOnInsert: { userId, id, createdAt: new Date() },
            },
            { upsert: !body.id },
          );
        }
      } else if (resource === "notifications") {
        if (body.all === true)
          await collection.updateMany(
            { userId },
            { $set: { readAt: new Date() } },
          );
        else
          await collection.updateOne(
            { userId, id: z.string().max(200).parse(body.id) },
            { $set: { readAt: new Date() } },
          );
      } else if (resource === "preferences") {
        const preferences = z
          .object({
            categories: z
              .array(
                z.enum([
                  "divergence",
                  "consensus-break",
                  "crowding",
                  "reversal",
                  "increase",
                  "thesis",
                  "outcome",
                  "reputation",
                  "security",
                ]),
              )
              .max(9)
              .optional(),
            timezone: z
              .string()
              .max(80)
              .refine((v) => {
                try {
                  new Intl.DateTimeFormat("en", { timeZone: v });
                  return true;
                } catch {
                  return false;
                }
              }),
            inApp: z.boolean(),
            telegram: z.boolean(),
            email: z.boolean(),
            frequency: z.enum(["immediate", "daily", "weekly"]),
            minimumReputation: z.number().min(0).max(100),
            minimumDivergence: z.number().min(0).max(100),
            quietStart: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
            quietEnd: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
          })
          .parse(body);
        await collection.updateOne(
          { userId, id: "default" },
          {
            $set: { ...preferences, updatedAt: new Date() },
            $setOnInsert: { userId, id: "default" },
          },
          { upsert: true },
        );
      } else throw new Error("INVALID");
      if (["following", "watchlists", "preferences"].includes(resource))
        await synchronizeTelegramPreferences(db, userId);
      return Response.json({ ok: true }, { headers: noStore });
    } catch (error) {
      if (error instanceof CentaurPermissionError)
        return Response.json(
          { error: error.message },
          { status: 403, headers: noStore },
        );
      if (isDatabaseFailure(error))
        return Response.json(
          { error: "Account data is temporarily unavailable" },
          { status: 503, headers: noStore },
        );
      const reason = error instanceof Error ? error.message : "";
      const status =
        reason === "UNAUTHORIZED"
          ? 401
          : reason === "FORBIDDEN"
            ? 403
            : reason === "TERMS_REQUIRED"
              ? 409
              : 400;
      return Response.json(
        {
          error:
            status === 409
              ? "Accept the current terms to activate personal features"
              : status === 401
                ? "Sign in required"
                : "Unable to complete request",
        },
        { status, headers: noStore },
      );
    }
  };
}
