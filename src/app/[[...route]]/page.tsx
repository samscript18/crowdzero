import { notFound } from "next/navigation";
import { analyze } from "@/lib/service";
import { emptyRaw, type Analysis, type Window } from "@/lib/types";
import Dashboard from "@/components/dashboard";
import { prepareView } from "@/lib/view";
import { scopedProof } from "@/lib/proof-scope";
import { hydrateEvidence } from "@/lib/materialized";
import { readRaw, readSnapshots } from "@/lib/store";
export const dynamic = "force-dynamic";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ route?: string[] }>;
  searchParams: Promise<{ window?: string; assetId?: string; theme?: string }>;
}) {
  const { route = [] } = await params,
    q = await searchParams;
  const page = route[0] ?? "overview";
  if (
    ![
      "overview",
      "traders",
      "consensus",
      "exposure",
      "proof",
      "reports",
      "methodology",
      "integrations",
      "settings",
    ].includes(page) ||
    route.length > 2
  )
    notFound();
  const window = (
    ["1D", "7D", "30D"].includes(q.window ?? "") ? q.window : "7D"
  ) as Window;
  let analysis: Analysis, error: string | undefined;
  try {
    analysis = await analyze(window);
    if (page === "proof" && (q.assetId || q.theme)) {
      const [raw, snapshots] = await Promise.all([readRaw(), readSnapshots()]);
      const p = scopedProof(
        raw,
        snapshots,
        analysis.alerts,
        window,
        q.assetId ? Number(q.assetId) : undefined,
        q.theme,
      );
      analysis = { ...analysis, proof: p.rows, calibration: p.calibration };
    }
    analysis = await hydrateEvidence(
      analysis,
      page,
      route[1] ? decodeURIComponent(route[1]) : undefined,
    );
  } catch (e) {
    error = e instanceof Error ? e.message : "Unable to read data";
    analysis = {
      raw: emptyRaw(),
      window,
      reputations: [],
      consensus: [],
      exposure: [],
      correlations: [],
      findings: [],
      proof: [],
      calibration: [],
      alerts: [],
      snapshots: [],
    };
  }
  return (
    <Dashboard
      analysis={prepareView(
        analysis,
        page,
        route[1] ? decodeURIComponent(route[1]) : undefined,
      )}
      page={page}
      detail={route[1] ? decodeURIComponent(route[1]) : undefined}
      error={error}
    />
  );
}
