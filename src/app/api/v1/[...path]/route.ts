import {
  CentaurPermissionError,
  requireCentaurPermission,
  withCentaurRequest,
} from "@/lib/centaur-permission";
import { NextResponse } from "next/server";
import { analyze } from "@/lib/service";
import { runTool } from "@/lib/integrations";
import { exposure } from "@/lib/engines";
import { scopedProof } from "@/lib/proof-scope";
import { readRaw, readSnapshots } from "@/lib/store";
import { hydrateEvidence } from "@/lib/materialized";
import { connectionStatus } from "@/lib/connection-status";
import { rateLimit } from "@/lib/rate-limit";
import { WINDOWS, type Window } from "@/lib/types";
export const dynamic = "force-dynamic";
async function handle(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  try {
    requireCentaurPermission("distribute");
    const quota = await rateLimit(request, "rest", 90);
    if (!quota.allowed)
      return NextResponse.json(
        { error: "Rate limit exceeded" },
        {
          status: 429,
          headers: { "retry-after": String(quota.retryAfter) },
        },
      );
    const { path } = await params;
    if (path.some((part) => part.length > 160))
      return NextResponse.json(
        { error: "Path parameter too long" },
        { status: 400 },
      );
    const q = new URL(request.url).searchParams;
    const window = q.get("window") ?? "7D";
    if (!WINDOWS.includes(window as Window))
      return NextResponse.json(
        { error: "window must be 1D, 7D or 30D" },
        { status: 400 },
      );
    const a = await analyze(window as Window);
    let data: unknown;
    switch (path[0]) {
      case "status":
        data = {
          connections: connectionStatus(),
          syncedAt: a.raw.syncedAt,
          storage: process.env.MONGODB_URI ? "mongodb" : "local-development",
          coverage: a.raw.coverage,
          channels: {
            telegram: !!process.env.TELEGRAM_BOT_TOKEN,
            x: !!(
              process.env.X_USER_ACCESS_TOKEN ||
              (process.env.X_PUBLISH_AUTH_MODE === "oauth1" &&
                connectionStatus().x.legacyCredentials)
            ),
            publishing: process.env.PUBLISH_ALERTS === "true",
          },
        };
        break;
      case "overview":
        data = {
          traders: a.raw.traders.length,
          positions: a.raw.openPositions.length,
          verified: a.reputations.filter((r) => r.verified).length,
          findings: a.findings,
          consensus: a.consensus.slice(0, 12),
          proof: a.proof,
        };
        break;
      case "traders":
        data = path[1]
          ? await runTool("get_trader_score", {
              traderId: Number(path[1]),
              window,
            })
          : a.reputations.map((r) => ({
              ...a.raw.traders.find((t) => t.id === r.traderId),
              ...r,
              history: undefined,
            }));
        break;
      case "consensus":
        data = path[1]
          ? await runTool("get_consensus", {
              asset: decodeURIComponent(path[1]),
              window,
            })
          : a.consensus.map((c) => ({
              ...c,
              asset: a.raw.assets.find((x) => x.id === c.assetId),
            }));
        break;
      case "exposure": {
        const ids = q.get("traderIds");
        const traderIds = ids === null ? undefined : ids.split(",");
        if (
          traderIds &&
          (traderIds.length > 100 ||
            traderIds.some((id) => !/^[1-9]\d*$/.test(id)))
        )
          return NextResponse.json(
            {
              error: "traderIds must contain at most 100 positive integer IDs",
            },
            { status: 400 },
          );
        data = {
          units: "position counts",
          themes: exposure(a.raw, a.reputations, traderIds?.map(Number)),
          correlations: a.correlations,
        };
        break;
      }
      case "proof": {
        if (q.has("assetId") || q.has("theme")) {
          const rawAssetId = q.get("assetId");
          const assetId = rawAssetId === null ? undefined : Number(rawAssetId);
          const theme = q.get("theme") ?? undefined;
          if (
            (rawAssetId !== null &&
              (!Number.isSafeInteger(assetId) || assetId! < 1)) ||
            (theme !== undefined && theme.length > 80)
          )
            return NextResponse.json(
              { error: "Invalid proof scope" },
              { status: 400 },
            );
          const [raw, snapshots] = await Promise.all([
            readRaw(),
            readSnapshots(),
          ]);
          const result = scopedProof(
            raw,
            snapshots,
            a.alerts,
            window as Window,
            assetId,
            theme,
          );
          data = { records: result.rows, calibration: result.calibration };
        } else data = { records: a.proof, calibration: a.calibration };
        break;
      }
      case "reports":
        const hydrated = path[1]
          ? await hydrateEvidence(a, "reports", decodeURIComponent(path[1]))
          : a;
        data = path[1]
          ? (hydrated.alerts.find(
              (f) => f.id === decodeURIComponent(path[1]),
            ) ?? a.findings.find((f) => f.id === decodeURIComponent(path[1])))
          : a.findings;
        break;
      case "alerts":
        data = a.alerts;
        break;
      case "snapshots":
        data = a.snapshots.filter((s) => s.window === window);
        break;
      case "assets":
        data = a.raw.assets;
        break;
      default:
        return NextResponse.json(
          { error: "Endpoint not found" },
          { status: 404 },
        );
    }
    if (data === undefined)
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json(
      {
        data,
        meta: { asOf: a.raw.syncedAt, window, coverage: a.raw.coverage },
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (e) {
    if (e instanceof CentaurPermissionError)
      return NextResponse.json(
        { error: e.message },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Request failed" },
      { status: 503 },
    );
  }
}

export async function GET(
  request: Request,
  context: Parameters<typeof handle>[1],
) {
  return withCentaurRequest(request, () => handle(request, context));
}
