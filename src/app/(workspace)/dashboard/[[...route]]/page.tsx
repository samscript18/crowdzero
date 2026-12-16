import { headers } from "next/headers";
import {
  requireCentaurPermission,
  withCentaurRequest,
} from "@/lib/centaur-permission";
import { PersonalWorkspace } from "@/components/personal-workspace";
import { userAccess } from "@/lib/user-access";
import { notFound, redirect } from "next/navigation";
import { analyze } from "@/lib/service";
import { emptyRaw, type Analysis, type Window } from "@/lib/types";
import Dashboard from "@/components/dashboard";
import { prepareView } from "@/lib/view";
import { scopedProof } from "@/lib/proof-scope";
import { hydrateEvidence } from "@/lib/materialized";
import { readRaw, readSnapshots } from "@/lib/store";
import type { Metadata } from "next";
export const dynamic = "force-dynamic";
async function metadata({
  params,
}: {
  params: Promise<{ route?: string[] }>;
}): Promise<Metadata> {
  const { route = [] } = await params;
  if (
    [
      "account",
      "settings",
      "watchlist",
      "following",
      "my-exposure",
      "saved",
      "notifications",
      "alerts",
    ].includes(route[0])
  )
    return {
      title: "Personal workspace",
      robots: { index: false, follow: false },
    };
  if (route[0] === "reports" && route[1]) {
    try {
      requireCentaurPermission("distribute");
      const a = await analyze(),
        id = decodeURIComponent(route[1]),
        f = [...a.findings, ...a.alerts].find((x) => x.id === id);
      if (f) {
        const image = `${process.env.APP_URL ?? "http://localhost:3000"}/api/cards/${encodeURIComponent(id)}`;
        return {
          title: f.title,
          description: f.summary,
          openGraph: {
            title: f.title,
            description: f.summary,
            images: [{ url: image, width: 1200, height: 630 }],
          },
          twitter: {
            card: "summary_large_image",
            title: f.title,
            description: f.summary,
            images: [image],
          },
        };
      }
    } catch {}
  }
  return {
    title: route[0]
      ? `${route[0][0].toUpperCase()}${route[0].slice(1)}`
      : "Know who beats the crowd",
  };
}
async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ route?: string[] }>;
  searchParams: Promise<{ window?: string; assetId?: string; theme?: string }>;
}) {
  const { route = [] } = await params,
    q = await searchParams;
  const page =
    route[0] === "settings"
      ? "account"
      : route[0] === "source-status"
        ? "settings"
        : (route[0] ?? "overview");
  if (
    [
      "account",
      "watchlist",
      "following",
      "my-exposure",
      "saved",
      "notifications",
      "alerts",
    ].includes(page) &&
    route.length === 1
  ) {
    try {
      await userAccess(page === "account");
    } catch (error) {
      if (error instanceof Error && error.message === "TERMS_REQUIRED")
        redirect("/dashboard/account");
      redirect("/login");
    }
    return <PersonalWorkspace page={page} />;
  }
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
    requireCentaurPermission("distribute");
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

export default async function Workspace(props: Parameters<typeof Page>[0]) {
  return withCentaurRequest(
    new Request("http://localhost", { headers: await headers() }),
    () => Page(props),
  );
}
export async function generateMetadata(props: Parameters<typeof metadata>[0]) {
  return withCentaurRequest(
    new Request("http://localhost", { headers: await headers() }),
    () => metadata(props),
  );
}
