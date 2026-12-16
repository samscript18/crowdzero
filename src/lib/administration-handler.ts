import { inngest, backgroundJobsEnabled } from "@/inngest/client";
import { publishingConnectionStatus } from "./x-publishing-connection";
import { requireCentaurPermission } from "./centaur-permission";
import { ObjectId } from "mongodb";
import { boundedJson } from "@/lib/request-body";
import { syncData } from "@/lib/service";
import { readAlerts } from "@/lib/store";
import { authAvailability } from "@/lib/auth";
import { adminAccess, sameOrigin } from "@/lib/user-access";
import { connectionStatus } from "@/lib/connection-status";
import { xPublishingFailure } from "./x-publishing-diagnostics";
import { publishXAlertForOperator, xAlertText } from "./integrations";
export function createAdministrationHandler(
  access: typeof adminAccess = adminAccess,
  loadAlerts: typeof readAlerts = readAlerts,
  publishOneX: typeof publishXAlertForOperator = publishXAlertForOperator,
) {
  return async function handler(
    request: Request,
    { params }: { params: Promise<{ section: string }> },
  ) {
    try {
      const { section } = await params;
      const { user, db, service } = await access();
      const context = await service.$context;
      const headers = { "Cache-Control": "private, no-store" };
      if (request.method === "POST") {
        sameOrigin(request);
        const body = await boundedJson(request);
        if (section === "x-test") {
          requireCentaurPermission("publish");
          if (
            body.confirm !== "PUBLISH_ONE_X_POST" ||
            typeof body.alertId !== "string" ||
            !body.alertId ||
            body.alertId.length > 200
          )
            return Response.json(
              { error: "Select and confirm one analysis to publish." },
              { status: 400, headers },
            );
          const alert = (await loadAlerts()).find(
            (item) => item.id === body.alertId,
          );
          const age = alert ? Date.now() - Date.parse(alert.loggedAt) : NaN;
          if (
            !alert ||
            alert.kind !== "divergence" ||
            alert.window !== "7D" ||
            !Number.isFinite(age) ||
            age < 0 ||
            age >= 86400000
          )
            return Response.json(
              { error: "Select a recent trader-disagreement analysis." },
              { status: 400, headers },
            );
          await db.collection("adminAuditLogs").insertOne({
            actorId: user.id,
            action: "x-test-post",
            alertId: alert.id,
            state: "requested",
            createdAt: new Date(),
          });
          try {
            const result = await publishOneX(alert.id, { confirmed: true });
            const postId = String(result.postId ?? "");
            if (!/^\d+$/.test(postId))
              throw Error("No verified post ID returned");
            await db.collection("adminAuditLogs").insertOne({
              actorId: user.id,
              action: "x-test-post",
              alertId: alert.id,
              state: "completed",
              postId,
              createdAt: new Date(),
            });
            return Response.json(
              {
                status: "sent",
                postId,
                url: `https://x.com/i/status/${postId}`,
              },
              { headers },
            );
          } catch (error) {
            const saved = (await loadAlerts()).find(
              (item) => item.id === alert.id,
            )?.deliveries?.x;
            const reason = xPublishingFailure(saved?.error || error);
            await db.collection("adminAuditLogs").insertOne({
              actorId: user.id,
              action: "x-test-post",
              alertId: alert.id,
              state: "failed-or-unverified",
              reason,
              createdAt: new Date(),
            });
            return Response.json(
              {
                error: reason,
              },
              { status: 503, headers },
            );
          }
        }
        if (section === "sync") {
          requireCentaurPermission(
            request.method === "POST" ? "ingest" : "analyze",
          );
          if (
            body.confirm !== "SYNC" ||
            process.env.CENTAUR_SYNC_AUTHORIZED !== "true" ||
            !process.env.CENTAUR_DATA_PERMISSION_REFERENCE
          )
            return Response.json(
              {
                error:
                  "Synchronization requires operator authorization and a recorded source permission reference",
              },
              { status: 403 },
            );
          await db.collection("adminAuditLogs").insertOne({
            actorId: user.id,
            action: "sync",
            state: "requested",
            createdAt: new Date(),
          });
          try {
            if (backgroundJobsEnabled()) {
              const queued = await inngest.send({
                name: "crowdzero/sync.requested",
                data: { force: true, full: body.full === true },
              });
              await db.collection("adminAuditLogs").insertOne({
                actorId: user.id,
                action: "sync",
                state: "queued",
                eventIds: queued.ids,
                createdAt: new Date(),
              });
              return Response.json(
                { queued: true, ids: queued.ids },
                { status: 202, headers },
              );
            }
            const result = await syncData(body.full === true);
            await db.collection("adminAuditLogs").insertOne({
              actorId: user.id,
              action: "sync",
              state: "completed",
              createdAt: new Date(),
            });
            return Response.json(
              { syncedAt: result.syncedAt, coverage: result.coverage },
              { headers },
            );
          } catch {
            await db.collection("adminAuditLogs").insertOne({
              actorId: user.id,
              action: "sync",
              state: "failed",
              createdAt: new Date(),
            });
            return Response.json(
              {
                error: "Synchronization failed; inspect private operator logs",
              },
              { status: 503 },
            );
          }
        }
        if (section === "alerts") {
          requireCentaurPermission("store");
          if (body.operation === "approve" || body.operation === "retry") {
            if (
              typeof body.alertId !== "string" ||
              body.alertId.length > 200 ||
              body.confirm !== "APPROVE_PUBLICATION" ||
              process.env.PUBLISH_ALERTS !== "true" ||
              !process.env.CENTAUR_DATA_PERMISSION_REFERENCE
            )
              return Response.json(
                {
                  error:
                    "Publication requires explicit operator and source authorization",
                },
                { status: 403 },
              );
            requireCentaurPermission("publish");
            const alert = (await loadAlerts()).find(
              (a) => a.id === body.alertId,
            );
            if (!alert)
              return Response.json(
                { error: "Alert not found" },
                { status: 404 },
              );
            await db
              .collection("alertControls")
              .createIndex({ alertId: 1 }, { unique: true });
            let reset = 0;
            if (body.operation === "retry") {
              if (body.confirmProviderNotDelivered !== true)
                return Response.json(
                  { error: "Verify non-delivery before requesting a retry" },
                  { status: 400 },
                );
              for (const [destination, delivery] of Object.entries(
                alert.deliveries || {},
              ))
                if (
                  delivery.status === "failed" &&
                  !destination.includes(".")
                ) {
                  const result = await db.collection("alerts").updateOne(
                    {
                      id: alert.id,
                      [`deliveries.${destination}.status`]: "failed",
                    },
                    { $unset: { [`deliveries.${destination}`]: "" } },
                  );
                  reset += result.modifiedCount;
                  if (destination === "x" && result.modifiedCount)
                    await db
                      .collection("x_publications")
                      .updateOne(
                        { alertId: alert.id, status: "failed" },
                        { $set: { status: "ready" }, $unset: { retryAt: "" } },
                      );
                }
              if (!reset)
                return Response.json(
                  {
                    error:
                      "No definitively failed deliveries are eligible; sent, sending and unknown states are retained",
                  },
                  { status: 409 },
                );
            }
            await db.collection("alertControls").updateOne(
              { alertId: alert.id },
              {
                $set: {
                  approvedAt: new Date(),
                  actorId: user.id,
                  suppressed: false,
                },
              },
              { upsert: true },
            );
            await db.collection("adminAuditLogs").insertOne({
              actorId: user.id,
              action:
                body.operation === "retry"
                  ? "retry-failed-delivery"
                  : "approve-publication",
              targetId: alert.id,
              reset,
              createdAt: new Date(),
            });
            return Response.json(
              { ok: true, eligibleForConfiguredWorker: true, reset },
              { headers },
            );
          }

          if (
            typeof body.alertId !== "string" ||
            body.alertId.length > 200 ||
            typeof body.suppressed !== "boolean"
          )
            return Response.json(
              { error: "Invalid operation" },
              { status: 400 },
            );
          await db
            .collection("alertControls")
            .createIndex({ alertId: 1 }, { unique: true });
          await db.collection("alertControls").updateOne(
            { alertId: body.alertId },
            {
              $set: {
                suppressed: body.suppressed,
                actorId: user.id,
                updatedAt: new Date(),
              },
            },
            { upsert: true },
          );
          await db.collection("adminAuditLogs").insertOne({
            actorId: user.id,
            action: body.suppressed ? "suppress-alert" : "restore-alert",
            targetId: body.alertId,
            createdAt: new Date(),
          });
          return Response.json({ ok: true }, { headers });
        }
        if (
          section !== "users" ||
          typeof body.userId !== "string" ||
          typeof body.action !== "string" ||
          !["suspend", "restore", "revoke"].includes(body.action) ||
          body.userId === user.id
        )
          return Response.json({ error: "Invalid operation" }, { status: 400 });
        const target = await context.internalAdapter.findUserById(body.userId);
        if (!target)
          return Response.json({ error: "Not found" }, { status: 404 });
        await db.collection("adminAuditLogs").insertOne({
          actorId: user.id,
          targetId: body.userId,
          action: body.action,
          state: "requested",
          createdAt: new Date(),
        });
        if (body.action !== "revoke")
          await context.internalAdapter.updateUser(body.userId, {
            suspended: body.action === "suspend",
          });
        if (body.action !== "restore")
          await context.internalAdapter.deleteUserSessions(body.userId);
        await db.collection("adminAuditLogs").insertOne({
          actorId: user.id,
          targetId: body.userId,
          action: body.action,
          state: "completed",
          createdAt: new Date(),
        });
        return Response.json({ ok: true }, { headers });
      }
      if (section === "sync") {
        requireCentaurPermission(
          request.method === "POST" ? "ingest" : "analyze",
        );
        const raw = await db
          .collection("metadata")
          .findOne(
            { _id: "sync" as never },
            { projection: { _id: 0, syncedAt: 1, coverage: 1 } },
          );
        return Response.json(
          {
            source: raw,
            operatorAuthorized: process.env.CENTAUR_SYNC_AUTHORIZED === "true",
            permissionRecorded: !!process.env.CENTAUR_DATA_PERMISSION_REFERENCE,
          },
          { headers },
        );
      }
      if (section === "x-test") {
        requireCentaurPermission("publish");
        const alerts = (await loadAlerts()).filter((alert) => {
          const age = Date.now() - Date.parse(alert.loggedAt);
          return (
            alert.kind === "divergence" &&
            alert.window === "7D" &&
            Number.isFinite(age) &&
            age >= 0 &&
            age < 86400000
          );
        });
        const ids = alerts.map((alert) => alert.id);
        const [controls, publications] = await Promise.all([
          db
            .collection("alertControls")
            .find({ alertId: { $in: ids } })
            .toArray(),
          db
            .collection("x_publications")
            .find({ alertId: { $in: ids } })
            .toArray(),
        ]);
        return Response.json(
          {
            rows: alerts
              .filter(
                (alert) =>
                  !controls.some(
                    (control) =>
                      control.alertId === alert.id && control.suppressed,
                  ) &&
                  !alert.deliveries?.x &&
                  !publications.some(
                    (record) =>
                      record.alertId === alert.id && record.status !== "ready",
                  ),
              )
              .slice(0, 10)
              .map((alert) => ({
                id: alert.id,
                title: alert.title,
                text: xAlertText(alert),
                card: `/api/cards/${encodeURIComponent(alert.id)}`,
                report: `/dashboard/reports/${encodeURIComponent(alert.id)}`,
                at: alert.loggedAt,
              })),
          },
          { headers },
        );
      }
      if (["alerts", "publications"].includes(section)) {
        const alerts = (await loadAlerts())
          .sort((a, b) => Date.parse(b.loggedAt) - Date.parse(a.loggedAt))
          .slice(0, 100);
        const controls = await db
          .collection("alertControls")
          .find({})
          .limit(1000)
          .toArray();
        const suppressed = new Set(
          controls.filter((c) => c.suppressed).map((c) => c.alertId),
        );
        return Response.json(
          {
            rows: alerts.map((a) =>
              section === "alerts"
                ? {
                    id: a.id,
                    title: a.title,
                    at: a.loggedAt,
                    suppressed: suppressed.has(a.id),
                  }
                : {
                    id: a.id,
                    title: a.title,
                    deliveries: Object.entries(a.deliveries || {}).map(
                      ([destination, d]) => ({
                        destination: destination.startsWith("telegram:")
                          ? "telegram personal or channel"
                          : destination,
                        status: d.status,
                        at: d.at,
                        postId: destination === "x" ? d.postId : undefined,
                        reason:
                          destination === "x" && d.error
                            ? xPublishingFailure(d.error)
                            : undefined,
                      }),
                    ),
                  },
            ),
          },
          { headers },
        );
      }
      if (section === "users") {
        const search =
          new URL(request.url).searchParams.get("search")?.slice(0, 100) || "";
        const filter: Record<string, unknown> = search
          ? {
              email: {
                $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
                $options: "i",
              },
            }
          : {};
        const cursor = new URL(request.url).searchParams.get("cursor");
        if (cursor) {
          if (!ObjectId.isValid(cursor))
            return Response.json({ error: "Invalid cursor" }, { status: 400 });
          filter._id = { $lt: new ObjectId(cursor) };
        }
        const state = new URL(request.url).searchParams.get("status");
        if (state === "suspended") filter.suspended = true;
        if (state === "active") filter.suspended = { $ne: true };
        const rows = await db
          .collection("user")
          .find(filter, {
            projection: {
              name: 1,
              email: 1,
              createdAt: 1,
              role: 1,
              suspended: 1,
            },
          })
          .sort({ _id: -1 })
          .limit(51)
          .toArray();
        const accounts = await db
          .collection("account")
          .find(
            { userId: { $in: rows.slice(0, 50).map((r) => r._id) } },
            { projection: { userId: 1, providerId: 1 } },
          )
          .toArray();
        return Response.json(
          {
            rows: rows.slice(0, 50).map((r) => ({
              ...r,
              id: String(r._id),
              _id: undefined,
              provider: accounts.find((a) => String(a.userId) === String(r._id))
                ?.providerId,
            })),
            next: rows.length > 50 ? String(rows[49]._id) : null,
          },
          { headers },
        );
      }
      if (section === "audit-logs")
        return Response.json(
          {
            rows: await db
              .collection("adminAuditLogs")
              .find({}, { projection: { _id: 0 } })
              .sort({ createdAt: -1 })
              .limit(100)
              .toArray(),
          },
          { headers },
        );
      if (["health", "integrations"].includes(section))
        return Response.json(
          {
            configuration: connectionStatus(),
            authentication: authAvailability(),
            xPublishing: await publishingConnectionStatus(db),
            brevo: !!process.env.BREVO_API_KEY,
            database: !!(await db.command({ ping: 1 })).ok,
          },
          { headers },
        );
      if (section === "overview")
        return Response.json(
          {
            registeredUsers: await db.collection("user").countDocuments(),
            providers: await db
              .collection("account")
              .aggregate([
                { $group: { _id: "$providerId", accounts: { $sum: 1 } } },
              ])
              .toArray(),
          },
          { headers },
        );
      return Response.json({ error: "Not found" }, { status: 404, headers });
    } catch {
      return Response.json(
        { error: "Administrator access required" },
        { status: 403, headers: { "Cache-Control": "private, no-store" } },
      );
    }
  };
}
