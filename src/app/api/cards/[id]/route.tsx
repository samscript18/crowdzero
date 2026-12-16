import {
  CentaurPermissionError,
  requireCentaurPermission,
  withCentaurRequest,
} from "@/lib/centaur-permission";
import { ImageResponse } from "next/og";
import { analyze } from "@/lib/service";
import { hydrateEvidence } from "@/lib/materialized";
import { rateLimit } from "@/lib/rate-limit";
export const runtime = "nodejs";
async function handle(
  _r: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  try {
    requireCentaurPermission("distribute");
    const quota = await rateLimit(_r, "cards", 20);
    if (!quota.allowed)
      return Response.json(
        { error: "Rate limit exceeded" },
        { status: 429, headers: { "retry-after": String(quota.retryAfter) } },
      );
    const a = await hydrateEvidence(
        await analyze(),
        "reports",
        decodeURIComponent(id),
      ),
      finding = [...a.findings, ...a.alerts].find(
        (f) => f.id === decodeURIComponent(id),
      );
    if (!finding)
      return Response.json({ error: "Report not found" }, { status: 404 });
    const c =
        a.alerts.find((f) => f.id === finding.id)?.evidence?.consensus ??
        a.consensus.find((c) => c.assetId === finding.assetId),
      asset = a.raw.assets.find((x) => x.id === finding.assetId);
    return new ImageResponse(
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: "#101819",
          color: "#f5f3e9",
          padding: "60px",
          fontFamily: "sans-serif",
          justifyContent: "space-between",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div
            style={{
              fontSize: 26,
              fontWeight: 700,
              color: "#d8ff62",
              letterSpacing: -1,
            }}
          >
            CROWDZERO
          </div>
          <div style={{ fontSize: 17, color: "#a1ad9b" }}>
            FOLLOW THE EVIDENCE
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 17, color: "#d8ff62", marginBottom: 15 }}>
            {`${asset?.symbol ?? finding.kind.toUpperCase()} · INTELLIGENCE REPORT`}
          </div>
          <div
            style={{
              fontSize: 44,
              fontWeight: 700,
              letterSpacing: -1,
              lineHeight: 1.15,
            }}
          >
            {finding.title}
          </div>
          {c ? (
            <div style={{ display: "flex", gap: 70, marginTop: 35 }}>
              {[
                ["THE CROWD", c.raw],
                ["CENTAUR SMART", c.smart],
                ["CROWDZERO", c.weighted],
              ].map(([label, value]) => (
                <div
                  key={String(label)}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    color: label === "CROWDZERO" ? "#d8ff62" : "#f5f3e9",
                  }}
                >
                  <span style={{ fontSize: 14, marginBottom: 7 }}>{label}</span>
                  <span style={{ fontSize: 60, fontWeight: 700 }}>
                    {value === null ? "—" : `${Number(value).toFixed(0)}%`}
                  </span>
                  <span style={{ fontSize: 13, color: "#95a298" }}>
                    LONG SHARE
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ fontSize: 23, color: "#a1ad9b", marginTop: 28 }}>
              {finding.summary.slice(0, 200)}
            </div>
          )}
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 14,
            color: "#95a298",
          }}
        >
          <span>
            {`Centaur data · ${a.raw.syncedAt?.slice(0, 10)} · ${a.window} scores`}
          </span>
          <span>Analytical warning · Inspect the evidence</span>
        </div>
      </div>,
      {
        width: 1200,
        height: 630,
        headers: {
          "content-disposition": `attachment; filename="crowdzero-${finding.kind}.png"`,
          "cache-control": "no-store",
        },
      },
    );
  } catch (error) {
    if (error instanceof CentaurPermissionError)
      return Response.json(
        { error: error.message },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    return Response.json(
      { error: "Unable to render evidence card" },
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
