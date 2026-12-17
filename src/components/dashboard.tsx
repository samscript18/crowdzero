"use client";
import { findReport } from "@/lib/reports";
import { useTraderFollows } from "./use-trader-follows";
import { LoaderCircle } from "lucide-react";
import {
  readableSummary,
  findingLabel,
  positionLabel,
  themeLabel,
} from "@/lib/display-copy";
import {
  CORRELATION_PERIODS,
  correlationPeriod,
} from "@/lib/correlation-period";
import { EntityAvatar } from "./entity-avatar";
import { Pagination } from "./pagination";
import { RefreshButton } from "./refresh-button";
import { ArrowLeft, Bookmark, BookmarkCheck } from "lucide-react";
import { WorkspaceContext } from "./workspace-context";
import { useEffect, useState, useTransition, type CSSProperties } from "react";
import Link from "next/link";
import { Empty, Panel, Stat } from "./workspace-components";
import { useWorkspace } from "./workspace-shell";
import { WorkspaceDataNotice } from "./workspace-data-notice";
import type { WorkspaceDataState } from "@/lib/workspace-state";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Layers3,
  Network,
  Radio,
  ShieldCheck,
  Target,
  Users,
  X,
  Zap,
} from "lucide-react";
import type { Analysis, Asset, Consensus, Finding, Window } from "@/lib/types";
import { exposure } from "@/lib/engines";
import { safeUrl, plainText } from "@/lib/public-utils";
import { HistoryChart, CalibrationChart } from "./charts";

const names: Record<string, string> = {
  overview: "Overview",
  traders: "Traders",
  consensus: "Market views",
  exposure: "Shared risks",
  proof: "Past results",
  reports: "Market reports",
  methodology: "How scores work",
  integrations: "Developer tools",
  settings: "Data status",
};
const descriptions: Record<string, string> = {
  overview: "See trader track records, current market views and shared risks.",
  traders: "Compare traders by their past calls, not their follower counts.",
  consensus:
    "Compare the crowd with trader groups and a view that gives higher scores more weight.",
  exposure: "See which assets and traders share the same market risks.",
  proof:
    "Review what happened after earlier calls and alerts, including losses.",
  reports: "Read recent market changes and open the records behind them.",
  methodology:
    "Learn how scores are calculated and how missing data affects them.",
  integrations: "Connect your app or AI tools to CROWDZERO.",
  settings: "Check data sources, recent updates and connection issues.",
};
const fmt = (n: number | null | undefined, d = 0) =>
  n === null || n === undefined || !Number.isFinite(n)
    ? "—"
    : n.toLocaleString("en-US", {
        maximumFractionDigits: d,
        minimumFractionDigits: d,
      });
const percent = (n: number | null | undefined, d = 0) =>
  n === null || n === undefined ? "—" : `${fmt(n, d)}%`;
const date = (s: string | null | undefined) =>
  s
    ? new Date(s).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      })
    : "Not synced";
function AssetName({ asset }: { asset: Asset | undefined }) {
  return (
    <div className="asset-cell">
      <EntityAvatar src={asset?.logoUrl} name={asset?.symbol || "?"} asset />
      <div>
        {asset?.symbol ?? "Unknown asset"}
        <span className="cell-label">
          {asset?.name ?? "Identity unavailable"}
        </span>
      </div>
    </div>
  );
}
function Badge({ verified, calls }: { verified: boolean; calls?: number }) {
  return verified ? (
    <span className="badge">
      <ShieldCheck size={10} />
      VERIFIED
    </span>
  ) : (
    <span className="badge neutral">
      {calls === 0 ? "UNSCORED" : "BUILDING RECORD"}
    </span>
  );
}
function Reading({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="reading">
      <span className="small muted">{label}</span>
      <strong>{percent(value)}</strong>
      <span className="small muted">long share</span>
    </div>
  );
}
function ConsensusTable({
  a,
  rows,
  compact = false,
}: {
  a: Analysis;
  rows: Consensus[];
  compact?: boolean;
}) {
  return rows.length ? (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>ASSET</th>
            <th>RAW LONG</th>
            {!compact && <th>CENTAUR SMART</th>}
            <th>CROWDZERO LONG</th>
            <th>GAP</th>
            {!compact && <th>TRADERS</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.assetId}>
              <td>
                <Link
                  href={`/dashboard/consensus/${c.assetId}?window=${a.window}`}
                >
                  <AssetName
                    asset={a.raw.assets.find((x) => x.id === c.assetId)}
                  />
                </Link>
              </td>
              <td>
                {percent(c.raw)}
                <div className="consensus-bar">
                  <span style={{ width: `${c.raw}%` }} />
                </div>
              </td>
              {!compact && <td>{percent(c.smart)}</td>}
              <td className="lime">
                {percent(c.weighted)}
                <div className="consensus-bar">
                  <span
                    style={{
                      width: `${c.weighted}%`,
                      background: "var(--lime)",
                    }}
                  />
                </div>
              </td>
              <td>
                <span
                  className={`badge ${Math.abs(c.gap) < 10 ? "neutral" : ""}`}
                >
                  {c.gap > 0 ? "+" : ""}
                  {fmt(c.gap, 1)} pp
                </span>
              </td>
              {!compact && <td>{c.traders}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty
      title="No matching positions"
      text="Open positions will appear here after syncing. Try another search or asset class."
    />
  );
}
function Leaders({ a, limit = 5 }: { a: Analysis; limit?: number }) {
  return a.reputations.some((r) => r.calls) ? (
    a.reputations
      .filter((r) => r.calls)
      .slice(0, limit)
      .map((r, i) => {
        const t = a.raw.traders.find((t) => t.id === r.traderId)!;
        return (
          <Link
            className="leader-row"
            href={`/dashboard/traders/${t.id}?window=${a.window}`}
            key={t.id}
          >
            <span className="rank">{String(i + 1).padStart(2, "0")}</span>
            <EntityAvatar src={t.avatarUrl} name={t.name} />
            <div className="grow">
              <strong>{t.name}</strong>
              <span className="cell-label">
                {r.calls} scored calls · {percent(r.integrity)} live
              </span>
            </div>
            <span className="score lime">{fmt(r.score, 1)}</span>
            <ChevronRight size={12} className="muted" />
          </Link>
        );
      })
  ) : (
    <Empty
      title="Reputation takes evidence"
      text="Scores need mature returns and a reconstructable crowd at entry. No Verified badge is awarded below 25 scored calls."
    />
  );
}
function FindingRow({ f }: { f: Finding }) {
  return (
    <Link
      href={`/dashboard/reports/${encodeURIComponent(f.id)}`}
      className="finding"
    >
      <span className="finding-icon">
        {f.kind === "crowding" ? <Layers3 size={14} /> : <Zap size={14} />}
      </span>
      <div className="grow">
        <h3>{f.title}</h3>
        <p>{readableSummary(f.summary)}</p>
      </div>
    </Link>
  );
}
export default function Dashboard({
  analysis: a,
  page,
  detail,
  dataState,
}: {
  analysis: Analysis;
  page: string;
  detail?: string;
  dataState: WorkspaceDataState;
}) {
  const router = useRouter(),
    pathname = usePathname(),
    query = useSearchParams(),
    reduced = useReducedMotion();
  const { search, setSearch, user, setSourceState, previousPath } =
    useWorkspace();
  const [pages, setPages] = useState<Record<string, number>>({});
  function currentPage(key: string, count: number) {
    return Math.max(1, Math.min(pages[key] || 1, Math.ceil(count / 12)));
  }
  function pageRows<T>(key: string, rows: T[]) {
    const p = currentPage(key, rows.length);
    return rows.slice((p - 1) * 12, p * 12);
  }
  function pager(key: string, count: number) {
    return (
      <Pagination
        page={currentPage(key, count)}
        total={count}
        label={key}
        onChange={(p) => setPages((old) => ({ ...old, [key]: p }))}
      />
    );
  }
  const [savedState, setSavedState] = useState<
    "loading" | "saved" | "unsaved" | "error"
  >("loading");
  const [saving, setSaving] = useState(false);
  const selectedFinding = detail ? findReport(a, detail) : undefined;
  const savedReportId = selectedFinding?.id ?? detail;
  useEffect(() => {
    let active = true;
    setSavedState(user ? "loading" : "unsaved");
    if (!user || page !== "reports" || !detail) return;
    fetch("/api/user/saved?id=" + encodeURIComponent(savedReportId!), {
      cache: "no-store",
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        if (active)
          setSavedState(
            data.rows.some((r: { id: string }) => r.id === savedReportId)
              ? "saved"
              : "unsaved",
          );
      })
      .catch(() => {
        if (active) setSavedState("error");
      });
    return () => {
      active = false;
    };
  }, [user?.id, page, detail, savedReportId]);

  useEffect(() => {
    setSourceState(dataState);
  }, [dataState.kind, dataState.title, setSourceState]);
  const [personalFindings, setPersonalFindings] = useState<Finding[] | null>(
    null,
  );
  const [personalOnly, setPersonalOnly] = useState(false);
  const [personalError, setPersonalError] = useState(false);
  useEffect(() => {
    let active = true;
    setPersonalFindings(null);
    setPersonalError(false);
    if (!user) {
      setPersonalOnly(false);
      return;
    }
    fetch("/api/user/summary?window=" + a.window, { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        if (active) setPersonalFindings(data.findings);
      })
      .catch(() => {
        if (active) setPersonalError(true);
      });
    return () => {
      active = false;
    };
  }, [user?.id, a.window]);
  const {
    follows,
    pending: pendingFollows,
    loading: followsLoading,
    loadError: followsError,
    toggleFollow,
    retry: retryFollows,
  } = useTraderFollows();
  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(
      null,
    ),
    [scope, setScope] = useState("all"),
    [filter, setFilter] = useState("all"),
    [sort, setSort] = useState("score"),
    [myFollows, setMyFollows] = useState(false),
    [status, setStatus] = useState<Record<string, unknown> | null>(null),
    [origin, setOrigin] = useState("https://your-deployment.example");
  useEffect(() => {
    setPages({});
  }, [
    page,
    detail,
    search,
    filter,
    sort,
    scope,
    a.window,
    query.get("correlationDays"),
  ]);
  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (page === "settings")
      fetch("/api/v1/status")
        .then((r) => r.json())
        .then((b) => setStatus(b.data ?? null))
        .catch(() => {});
  }, [page]);
  const notify = (text: string, isError = false) =>
    setToast({ text, error: isError });
  const follow = async (id: number) => {
    const result = await toggleFollow(id);
    if (
      result.status === "unauthorized" ||
      result.status === "account-required"
    ) {
      const destination = pathname + (query.size ? "?" + query.toString() : "");
      router.push(
        (result.status === "unauthorized" ? "/login" : "/dashboard/account") +
          "?next=" +
          encodeURIComponent(destination),
      );
    } else if (result.status === "saved") {
      notify(
        result.following
          ? "Trader added to your follows"
          : "Trader removed from your follows",
      );
    } else if (result.status === "failed") {
      notify(
        "Couldn’t save that change. Your previous follow setting has been restored. Please try again.",
        true,
      );
    }
  };
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify("Copied to clipboard");
    } catch {
      notify("Clipboard unavailable. Select and copy the text instead.", true);
    }
  };
  const download = (name: string, data: unknown) => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `crowdzero-${name}.json`;
    link.click();
    URL.revokeObjectURL(url);
    notify("Evidence exported");
  };
  const assets = a.raw.assets,
    traders = a.raw.traders,
    verified = a.reputations.filter((r) => r.verified),
    searchLower = search.toLowerCase(),
    hasData = !!a.raw.syncedAt;
  const asset = (id: number) => assets.find((x) => x.id === id),
    trader = (id: number) => traders.find((x) => x.id === id),
    rep = (id: number) => a.reputations.find((x) => x.traderId === id);
  const windowUrl = (w: Window) => {
    const q = new URLSearchParams(query.toString());
    q.set("window", w);
    return `${pathname}?${q.toString()}`;
  };
  const exp = exposure(a.raw, a.reputations, myFollows ? follows : undefined);
  const currentCons = detail
    ? a.consensus.find(
        (c) =>
          String(c.assetId) === detail ||
          asset(c.assetId)?.symbol.toLowerCase() === detail.toLowerCase(),
      )
    : undefined;
  const targetTrader = detail
    ? traders.find((t) => String(t.id) === detail || t.slug === detail)
    : undefined;
  const targetRep = targetTrader ? rep(targetTrader.id) : undefined;
  function overview() {
    const top = a.consensus[0],
      history = top
        ? a.snapshots
            .filter((s) => s.window === a.window)
            .slice(-48)
            .map((s) => ({
              date: new Date(s.at).toLocaleString("en-GB", {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                timeZone: "UTC",
              }),
              raw: s.consensus.find((c) => c.assetId === top.assetId)?.raw,
              weighted: s.consensus.find((c) => c.assetId === top.assetId)
                ?.weighted,
            }))
        : [];
    return (
      <>
        <div className="stats-grid">
          <Stat
            label="TRACKED TRADERS"
            value={fmt(traders.length)}
            foot={`${a.reputations.filter((r) => r.calls).length} with scored history`}
            icon={Users}
          />
          <Stat
            label="VERIFIED TRADERS"
            value={fmt(verified.length)}
            foot="Score ≥ 80 · At least 25 calls"
            icon={ShieldCheck}
          />
          <Stat
            label="OPEN POSITIONS"
            value={fmt(a.raw.openPositions.length)}
            foot={`${a.consensus.length} assets · Position counts`}
            icon={Layers3}
          />
          <Stat
            label="ACTIVE FINDINGS"
            value={fmt(a.findings.length)}
            foot={`${a.findings.filter((f) => f.kind === "divergence").length} crowd / reputation divergences`}
            icon={Radio}
          />
        </div>
        <div className="two-col">
          <Panel
            title="Where traders disagree"
            subtitle="Compare all traders with a view that gives higher-scoring traders more weight."
            action={
              <Link className="text-link" href="/dashboard/consensus">
                Explore consensus
              </Link>
            }
          >
            <ConsensusTable a={a} rows={a.consensus.slice(0, 5)} compact />
          </Panel>
          <Panel
            title="Top-rated traders"
            subtitle="Scores based on past trading calls."
            action={
              <Link className="text-link" href="/dashboard/traders">
                View traders
              </Link>
            }
          >
            <Leaders a={a} />
          </Panel>
        </div>
        <div className="two-col">
          <Panel
            title={
              top
                ? `${asset(top.assetId)?.symbol} · consensus over time`
                : "Consensus over time"
            }
            subtitle="Watch the crowd and reputation form, hold, and break"
            action={
              <div className="legend">
                <span>
                  <i className="gray" />
                  Raw
                </span>
                <span>
                  <i />
                  CROWDZERO
                </span>
              </div>
            }
          >
            <div className="chart-wrap">
              <HistoryChart data={history} />
            </div>
          </Panel>
          <Panel
            title="Shared risks across assets"
            subtitle="How open positions are spread across market themes."
            action={
              <Link href="/dashboard/exposure" className="text-link"></Link>
            }
          >
            {a.exposure.length ? (
              a.exposure.slice(0, 4).map((t) => (
                <div className="theme-row" key={t.theme}>
                  <div className="theme-row-top">
                    <span>{themeLabel(t.theme)}</span>
                    <span className="lime">{percent(t.share)}</span>
                  </div>
                  <div className="progress">
                    <span style={{ width: `${t.share}%` }} />
                  </div>
                  <div className="theme-meta">
                    <span>
                      {t.traders} traders · {t.assets.length} assets
                    </span>
                    <span>{t.positions} positions</span>
                  </div>
                </div>
              ))
            ) : (
              <Empty
                title="No open exposure yet"
                text="Themes populate from tracked positions. Measured correlations need an external price feed."
              />
            )}
          </Panel>
        </div>
        <Panel
          title="Latest market updates"
          subtitle="Changes worth a closer look, with links to the source."
          action={
            <div className="workspace-actions">
              {user && (
                <button
                  className="button small"
                  aria-pressed={personalOnly}
                  onClick={() => setPersonalOnly(!personalOnly)}
                >
                  {personalOnly ? "Show all findings" : "For you"}
                </button>
              )}
              <Link className="text-link" href="/dashboard/reports">
                All intelligence
              </Link>
            </div>
          }
        >
          {personalOnly && personalFindings === null ? (
            <Empty
              title={
                personalError
                  ? "Personal intelligence unavailable"
                  : "Loading your intelligence"
              }
              text={
                personalError
                  ? "Your relevant findings could not be loaded. Shared analytics remain available."
                  : "Matching the evidence to your follows and watchlists."
              }
            />
          ) : (personalOnly ? personalFindings || [] : a.findings).length ? (
            (personalOnly ? personalFindings || [] : a.findings)
              .slice(0, 4)
              .map((f) => <FindingRow f={f} key={f.id} />)
          ) : personalOnly ? (
            <Empty
              title="No current findings match your workspace"
              text="Findings relevant to your followed traders and watchlists will appear here when they qualify."
            />
          ) : (
            <Empty
              title="No new market updates"
              text="Signals appear when live evidence meets the published thresholds. Nothing is manufactured to fill this feed."
            />
          )}
        </Panel>
      </>
    );
  }
  function traderPage() {
    if (detail) {
      if (!targetTrader || !targetRep)
        return (
          <Empty
            title="Trader not found"
            text="Return to the leaderboard to select a tracked trader."
            action={
              <Link className="button" href="/dashboard/traders">
                View traders
              </Link>
            }
          />
        );
      const t = targetTrader,
        r = targetRep,
        stats = a.raw.traderStats.find((s) => s.traderId === t.id)?.summary
          .timeBasedPerformances[a.window];
      return (
        <>
          <div className="panel spaced">
            <div className="profile-hero">
              <EntityAvatar src={t.avatarUrl} name={t.name} />
              <div>
                <h1>{t.name}</h1>
                <div className="row">
                  <Badge verified={r.verified} calls={r.calls} />
                  <span className="small muted">
                    {t.source?.handle
                      ? `@${t.source.handle}`
                      : t.source?.platform}
                  </span>
                  {safeUrl(t.source?.profileUrl) && (
                    <a
                      href={safeUrl(t.source?.profileUrl)!}
                      target="_blank"
                      rel="noreferrer"
                      className="text-link"
                    >
                      Source <ExternalLink size={11} />
                    </a>
                  )}
                </div>
              </div>
              <button
                className={`button ${follows.includes(t.id) ? "" : "primary"}`}
                onClick={() => void follow(t.id)}
                disabled={
                  followsLoading || followsError || pendingFollows.has(t.id)
                }
                aria-pressed={follows.includes(t.id)}
                aria-busy={followsLoading || pendingFollows.has(t.id)}
              >
                {followsLoading || pendingFollows.has(t.id) ? (
                  <LoaderCircle
                    size={13}
                    className="busy-spinner"
                    aria-hidden="true"
                  />
                ) : follows.includes(t.id) ? (
                  <Check size={13} />
                ) : (
                  <Users size={13} />
                )}{" "}
                {followsLoading
                  ? "Loading…"
                  : pendingFollows.has(t.id)
                    ? follows.includes(t.id)
                      ? "Following…"
                      : "Unfollowing…"
                    : follows.includes(t.id)
                      ? "Following"
                      : "Follow trader"}
              </button>
              <div
                className="score-ring"
                style={{ "--score": r.score } as CSSProperties}
              >
                <span>{fmt(r.score, 1)}</span>
              </div>
            </div>
            <div className="profile-stats">
              <div>
                <span className="small muted">SCORED CALLS</span>
                <strong>{r.calls}</strong>
              </div>
              <div>
                <span className="small muted">LIVE CALL INTEGRITY</span>
                <strong>{percent(r.integrity)}</strong>
              </div>
              <div>
                <span className="small muted">AUDIENCE</span>
                <strong>{fmt(t.source?.audienceCount)}</strong>
              </div>
              <div>
                <span className="small muted">90-DAY SCORE VARIATION</span>
                <strong>{fmt(r.consistency, 1)}</strong>
              </div>
            </div>
          </div>
          <div className="equal-col">
            <Panel
              title="How this trader’s score changed"
              subtitle="Scores are recalculated from past calls. Older calls count less."
            >
              <div className="chart-wrap">
                <HistoryChart
                  data={r.history.map((c) => ({
                    date: date(c.at),
                    score: c.scoreAfter,
                  }))}
                  keys={["score"]}
                />
              </div>
            </Panel>
            <Panel
              title="Centaur performance"
              subtitle={`${a.window} fixed-window outcomes · Centaur’s own statistics`}
            >
              <div className="panel-body">
                <div className="setup-step">
                  <span>Win rate</span>
                  <b>{percent(stats?.winRatePercentage, 1)}</b>
                </div>
                <div className="setup-step">
                  <span>Average return</span>
                  <b>{percent(stats?.averageReturnPercentage, 2)}</b>
                </div>
                <div className="setup-step">
                  <span>Median return</span>
                  <b>{percent(stats?.medianReturnPercentage, 2)}</b>
                </div>
                <div className="setup-step">
                  <span>Sharpe ratio</span>
                  <b>{fmt(stats?.sharpeRatio, 2)}</b>
                </div>
              </div>
            </Panel>
          </div>
          <Panel
            title="The calls behind the score"
            subtitle="Crowd at entry, conviction, integrity weight, and the resulting score movement"
            action={
              <button
                className="text-link button ghost"
                onClick={() => download(`trader-${t.id}`, r)}
              >
                <Download size={12} />
                Export evidence
              </button>
            }
          >
            {r.history.length ? (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>ENTRY</th>
                      <th>CALL</th>
                      <th>CROWD ON SIDE</th>
                      <th>CONVICTION</th>
                      <th>INTEGRITY × AGE</th>
                      <th>RETURN</th>
                      <th>SCORE Δ</th>
                      <th>EVIDENCE</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows("calls", [...r.history].reverse()).map((c) => {
                      const source = a.raw.messages.find(
                        (m) => m.id === c.messageId,
                      );
                      return (
                        <tr key={c.eventId}>
                          <td>{date(c.at)}</td>
                          <td>
                            {asset(c.assetId)?.symbol}{" "}
                            <span
                              className={
                                c.direction === "long" ? "green" : "red"
                              }
                            >
                              {positionLabel(c.direction)}
                            </span>
                          </td>
                          <td>{percent(c.crowd * 100)}</td>
                          <td>{fmt(c.conviction, 2)}</td>
                          <td>
                            {fmt(c.integrityWeight, 2)} × {fmt(c.ageWeight, 2)}
                          </td>
                          <td className={c.outcome ? "green" : "red"}>
                            {percent(c.returnPercentage, 2)}
                          </td>
                          <td className={c.delta >= 0 ? "lime" : "red"}>
                            {c.delta >= 0 ? "+" : ""}
                            {fmt(c.delta, 3)}
                          </td>
                          <td>
                            {safeUrl(source?.source.preview?.url) ? (
                              <a
                                className="text-link"
                                href={safeUrl(source?.source.preview?.url)!}
                                target="_blank"
                                rel="noreferrer"
                              >
                                Original post <ExternalLink size={10} />
                              </a>
                            ) : (
                              <span className="muted">Event #{c.eventId}</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty
                title="Not enough completed calls to score yet"
                text="Calls need a live source event, a reconstructable crowd, and a mature return. Assumed and auto-generated events are excluded."
              />
            )}
            {pager("calls", r.history.length)}
          </Panel>
          <div className="equal-col section-gap">
            <Panel
              title="Scores by asset and theme"
              subtitle="Asset and theme scores use the same published method"
            >
              <div className="panel-body">
                {r.specialists.length ? (
                  r.specialists
                    .sort((a, b) => b.calls - a.calls)
                    .map((s) => (
                      <div className="setup-step" key={s.key}>
                        <span>
                          {s.key.startsWith("asset:")
                            ? asset(Number(s.key.split(":")[1]))?.symbol
                            : themeLabel(s.key.slice(6))}{" "}
                          <small className="muted">· {s.calls} calls</small>
                        </span>
                        <b className="lime">{fmt(s.score, 1)}</b>
                      </div>
                    ))
                ) : (
                  <Empty title="No specialist history" />
                )}
              </div>
            </Panel>
            <Panel
              title="Current positions"
              subtitle="Open positions · Not portfolio weights"
            >
              {pageRows(
                "positions",
                a.raw.openPositions.filter((p) => p.traderId === t.id),
              ).map((p) => (
                <div className="leader-row" key={p.id}>
                  <Link
                    className="grow"
                    href={`/dashboard/consensus/${p.assetId}`}
                  >
                    <AssetName asset={asset(p.assetId)} />
                  </Link>
                  <span
                    className={`badge ${p.direction === "short" ? "warning" : ""}`}
                  >
                    {positionLabel(p.direction)}
                  </span>
                  <span
                    className={
                      Number(p.currentReturnPercentage) >= 0 ? "green" : "red"
                    }
                  >
                    {percent(p.currentReturnPercentage, 2)}
                  </span>
                </div>
              ))}
              {!a.raw.openPositions.some((p) => p.traderId === t.id) && (
                <Empty
                  title="No open positions"
                  text="This trader has no open positions in the available dataset. New positions will appear after a source update."
                />
              )}
              {pager(
                "positions",
                a.raw.openPositions.filter((p) => p.traderId === t.id).length,
              )}
            </Panel>
          </div>
        </>
      );
    }
    const rows = a.reputations
      .filter((r) => {
        const t = trader(r.traderId);
        return (
          t &&
          `${t.name} ${t.source?.handle ?? ""}`
            .toLowerCase()
            .includes(searchLower) &&
          (filter !== "verified" || r.verified) &&
          (filter !== "following" || follows.includes(t.id))
        );
      })
      .sort((x, y) =>
        sort === "calls"
          ? y.calls - x.calls
          : sort === "integrity"
            ? (y.integrity ?? -1) - (x.integrity ?? -1)
            : y.score - x.score,
      );
    return (
      <Panel
        title="Reputation leaderboard"
        subtitle="Everyone starts at 50. Evidence moves the score."
        action={
          <button
            className="button small"
            onClick={() => download("leaderboard", rows)}
          >
            <Download size={12} />
            Export
          </button>
        }
      >
        <div className="filters">
          <label className="sr-only" htmlFor="trader-search">
            Search traders
          </label>
          <input
            id="trader-search"
            className="input"
            placeholder="Search traders…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="select"
            aria-label="Filter traders"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">All traders</option>
            <option value="verified">Verified only</option>
            <option value="following">My follows</option>
          </select>
          <select
            className="select"
            aria-label="Sort traders"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="score">Highest score</option>
            <option value="calls">Most scored calls</option>
            <option value="integrity">Best record quality</option>
          </select>
        </div>
        {rows.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>RANK</th>
                  <th>TRADER</th>
                  <th>CROWDZERO SCORE</th>
                  <th>STATUS</th>
                  <th>CALLS</th>
                  <th>RECORD QUALITY</th>
                  <th>AUDIENCE</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {pageRows("traders", rows).map((r, i) => {
                  const t = trader(r.traderId)!;
                  return (
                    <tr key={t.id}>
                      <td className="muted">
                        {String(
                          (currentPage("traders", rows.length) - 1) * 12 +
                            i +
                            1,
                        ).padStart(2, "0")}
                      </td>
                      <td>
                        <Link
                          className="trader-cell"
                          href={`/dashboard/traders/${t.id}?window=${a.window}`}
                        >
                          <EntityAvatar src={t.avatarUrl} name={t.name} />
                          <span>
                            {t.name}
                            <span className="cell-label">
                              {t.source?.handle
                                ? `@${t.source.handle}`
                                : t.source?.platform}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td>
                        <span className="score lime">{fmt(r.score, 1)}</span>
                      </td>
                      <td>
                        <Badge verified={r.verified} calls={r.calls} />
                      </td>
                      <td>{r.calls}</td>
                      <td>{percent(r.integrity)}</td>
                      <td>{fmt(t.source?.audienceCount)}</td>
                      <td>
                        <button
                          className="button small"
                          aria-label={`${follows.includes(t.id) ? "Unfollow" : "Follow"} ${t.name}`}
                          onClick={() => void follow(t.id)}
                          disabled={
                            followsLoading ||
                            followsError ||
                            pendingFollows.has(t.id)
                          }
                          aria-pressed={follows.includes(t.id)}
                          aria-busy={followsLoading || pendingFollows.has(t.id)}
                        >
                          {(followsLoading || pendingFollows.has(t.id)) && (
                            <LoaderCircle
                              size={12}
                              className="busy-spinner"
                              aria-hidden="true"
                            />
                          )}
                          {followsLoading
                            ? "Loading…"
                            : pendingFollows.has(t.id)
                              ? follows.includes(t.id)
                                ? "Following…"
                                : "Unfollowing…"
                              : follows.includes(t.id)
                                ? "Following"
                                : "Follow"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title="No traders match this view"
            text="Try another search, or switch back to all traders."
          />
        )}
        {pager("traders", rows.length)}
      </Panel>
    );
  }
  function consensusPage() {
    if (detail) {
      const c = currentCons;
      if (!c)
        return (
          <Empty
            title="No open consensus for this asset"
            action={
              <Link className="button" href="/dashboard/consensus">
                All assets
              </Link>
            }
          />
        );
      const symbol = asset(c.assetId)?.symbol;
      const history = a.snapshots
        .filter((s) => s.window === a.window)
        .slice(-168)
        .map((s) => {
          const x = s.consensus.find((x) => x.assetId === c.assetId);
          return { date: date(s.at), raw: x?.raw, weighted: x?.weighted };
        });
      return (
        <>
          <div className="panel spaced">
            <div className="panel-head">
              <AssetName asset={asset(c.assetId)} />
              <span className="badge">{c.traders} TRADERS</span>
            </div>
            <div className="panel-body split-reading">
              <Reading label="Raw consensus" value={c.raw} />
              <Reading label="Centaur smart money" value={c.smart} />
              <Reading label="CROWDZERO" value={c.weighted} />
            </div>
            <div className="panel-body">
              <p className="help">
                Centaur smart long share is calculated from its smart-group
                longs and shorts. Its separate net positioning metric is{" "}
                {percent(c.smartNet, 2)} and uses eligible traders as the
                denominator.
              </p>
            </div>
          </div>
          <div className="equal-col">
            <Panel
              title={`${symbol} · consensus history`}
              subtitle="Hourly snapshots from the moment CROWDZERO started observing"
            >
              <div className="chart-wrap">
                <HistoryChart data={history} />
              </div>
            </Panel>
            <Panel
              title="The point of disagreement"
              subtitle="Centaur thesis debate, linked to its source"
            >
              <div className="panel-body">
                <div className="quote">
                  {c.crux ??
                    "No explicit thesis crux is available for this asset. Opposing arguments are shown below when Centaur provides them."}
                </div>
                <div className="setup-step">
                  <span>Verified traders long</span>
                  <b>{fmt(c.verifiedLong, 1)}</b>
                </div>
                <div className="setup-step">
                  <span>Verified traders short</span>
                  <b>{fmt(c.verifiedShort, 1)}</b>
                </div>
              </div>
            </Panel>
          </div>
          <div className="equal-col">
            {(["long", "short"] as const).map((side) => (
              <Panel
                key={side}
                title={`${side === "long" ? "Bull" : "Bear"} case`}
                subtitle="Arguments from Centaur theses"
              >
                <div className="panel-body">
                  {c.theses.filter((t) => t.side === side).length ? (
                    c.theses
                      .filter((t) => t.side === side)
                      .map((t) => (
                        <div className="quote" key={t.id}>
                          <b>{t.title}</b>
                          <p>{t.statement}</p>
                          {t.wrongIf && (
                            <small>Invalidated if: {t.wrongIf}</small>
                          )}
                          <small>
                            {t.status} ·{" "}
                            {
                              new Set(t.latestSupport.map((s) => s.traderId))
                                .size
                            }{" "}
                            visible backers
                          </small>
                        </div>
                      ))
                  ) : (
                    <Empty
                      title="No thesis supplied"
                      text="CROWDZERO displays the available evidence without inventing an opposing argument."
                    />
                  )}
                </div>
              </Panel>
            ))}
          </div>
          <Panel
            title="Who is positioned"
            subtitle="See which traders have positions and how much their scores affect the result."
          >
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>TRADER</th>
                    <th>SIDE</th>
                    <th>SCORE</th>
                    <th>ENTRY</th>
                    <th>LIVE RETURN</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows(
                    "positions",
                    a.raw.openPositions.filter((p) => p.assetId === c.assetId),
                  ).map((p) => (
                    <tr key={p.id}>
                      <td>
                        <Link href={`/dashboard/traders/${p.traderId}`}>
                          {trader(p.traderId)?.name ?? `Trader #${p.traderId}`}
                        </Link>
                      </td>
                      <td className={p.direction === "long" ? "green" : "red"}>
                        {positionLabel(p.direction)}
                      </td>
                      <td>{fmt(rep(p.traderId)?.score, 1)}</td>
                      <td>{fmt(p.openPrice, 2)}</td>
                      <td>{percent(p.currentReturnPercentage, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pager(
              "positions",
              a.raw.openPositions.filter((p) => p.assetId === c.assetId).length,
            )}
          </Panel>
        </>
      );
    }
    const rows = a.consensus.filter((c) => {
      const x = asset(c.assetId);
      return (
        x &&
        `${x.symbol} ${x.name}`.toLowerCase().includes(searchLower) &&
        (scope === "all" || x.resolvedAssetClass === scope)
      );
    });
    return (
      <Panel
        title="Compare trader positions"
        subtitle="Gap is measured in percentage points of long share"
      >
        <div className="filters">
          <input
            className="input"
            aria-label="Search assets"
            placeholder="Search an asset…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="select"
            aria-label="Asset class"
            value={scope}
            onChange={(e) => setScope(e.target.value)}
          >
            <option value="all">All asset classes</option>
            {["crypto", "stocks", "indices", "commodities", "fx"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <ConsensusTable a={a} rows={pageRows("assets", rows)} />
        {pager("assets", rows.length)}
      </Panel>
    );
  }
  const [correlationPending, startCorrelationTransition] = useTransition();
  const selectedCorrelationPeriod = correlationPeriod(
    query.get("correlationDays"),
  );
  function exposurePage() {
    const total = exp.reduce((s, x) => s + x.positions, 0),
      top = exp[0];
    return (
      <>
        <div className="tabs">
          <button
            className={!myFollows ? "active" : ""}
            onClick={() => setMyFollows(false)}
          >
            All tracked traders
          </button>
          <button
            className={myFollows ? "active" : ""}
            onClick={() => setMyFollows(true)}
          >
            My follows <span className="muted">({follows.length})</span>
          </button>
        </div>
        {myFollows && (
          <Panel
            title="Build your follow list"
            subtitle="Saved to your account. Select the traders whose exposure you want to inspect."
          >
            <div className="follow-picker">
              {traders.map((t) => (
                <button
                  className={`follow-chip ${follows.includes(t.id) ? "active" : ""}`}
                  key={t.id}
                  onClick={() => void follow(t.id)}
                  disabled={
                    followsLoading || followsError || pendingFollows.has(t.id)
                  }
                  aria-pressed={follows.includes(t.id)}
                  aria-busy={followsLoading || pendingFollows.has(t.id)}
                >
                  {followsLoading || pendingFollows.has(t.id) ? (
                    <LoaderCircle
                      size={12}
                      className="busy-spinner"
                      aria-hidden="true"
                    />
                  ) : follows.includes(t.id) ? (
                    <Check size={12} aria-hidden="true" />
                  ) : null}{" "}
                  {t.name}
                  {pendingFollows.has(t.id) && (
                    <span className="follow-saving">Saving…</span>
                  )}
                </button>
              ))}
            </div>
          </Panel>
        )}
        <div className="stats-grid section-gap">
          <Stat
            label="OPEN POSITION COUNTS"
            value={fmt(total)}
            foot="No sizing or leverage data available"
            icon={Layers3}
          />
          <Stat
            label="LARGEST SHARED THEME"
            value={percent(top?.share)}
            foot={top ? themeLabel(top.theme) : "Waiting for open positions"}
            icon={Target}
          />
          <Stat
            label="THEMES"
            value={fmt(exp.length)}
            foot="Curated taxonomy + external mappings"
            icon={Network}
          />
          <Stat
            label="MEASURED PAIRS"
            value={fmt(a.correlations.length)}
            foot="90-day returns · ≥30 aligned observations"
            icon={Activity}
          />
        </div>
        <div className="two-col">
          <Panel
            title="How assets are connected"
            subtitle="Assets connect to themes they share. Values count positions, not money invested."
          >
            <ExposureNetwork themes={exp} assets={assets} />
          </Panel>
          <Panel
            title="Where positions concentrate"
            subtitle="Each open position counts once"
          >
            {exp.length ? (
              pageRows("themes", exp).map((t) => (
                <div className="theme-row" key={t.theme}>
                  <div className="theme-row-top">
                    <span>{themeLabel(t.theme)}</span>
                    <b>{percent(t.share)}</b>
                  </div>
                  <div className="progress">
                    <span style={{ width: `${t.share}%` }} />
                  </div>
                  <div className="theme-meta">
                    <span>
                      {t.positions} positions · {t.traders} traders
                    </span>
                    <span>
                      {t.longs} long / {t.shorts} short
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <Empty
                title={
                  myFollows
                    ? "Choose traders to inspect"
                    : "No position exposure yet"
                }
                text="Position counts show concentration; they cannot tell you the amount of money at risk."
              />
            )}
            {pager("themes", exp.length)}
          </Panel>
        </div>
        {top && top.share >= 25 && (
          <div className="notice">
            {percent(top.share)} of {myFollows ? "your followed" : "tracked"}{" "}
            open positions fall within {themeLabel(top.theme)}. This is a share
            of position counts, never a portfolio weight.
          </div>
        )}
        <Panel
          title="Which assets move together"
          subtitle={`Compare daily price changes over ${selectedCorrelationPeriod.label.toLowerCase()}.`}
          action={
            <label className="correlation-period-control">
              <span className="sr-only">Comparison period</span>
              <select
                className="select"
                aria-label="Comparison period"
                value={selectedCorrelationPeriod.days}
                disabled={correlationPending}
                onChange={(event) => {
                  const next = new URLSearchParams(query.toString());
                  next.set("correlationDays", event.target.value);
                  setPages((old) => ({ ...old, correlations: 1 }));
                  startCorrelationTransition(() =>
                    router.replace(`${pathname}?${next}`, { scroll: false }),
                  );
                }}
              >
                {CORRELATION_PERIODS.map((period) => (
                  <option key={period.days} value={period.days}>
                    {period.label}
                  </option>
                ))}
              </select>
            </label>
          }
        >
          {correlationPending && (
            <p className="correlation-period-note" role="status">
              Updating comparison…
            </p>
          )}
          {selectedCorrelationPeriod.days <= 30 && (
            <p className="correlation-period-note">
              Short periods use fewer daily observations and can change sharply.
              At least {selectedCorrelationPeriod.minimum} matching price
              changes are required.
            </p>
          )}
          {selectedCorrelationPeriod.days === 365 && (
            <p className="correlation-period-note">
              Uses available price history within the last year. Some assets may
              have less history; check the observation count.
            </p>
          )}
          {a.correlations.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>ASSET A</th>
                    <th>ASSET B</th>
                    <th>CORRELATION</th>
                    <th>OBSERVATIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows("correlations", a.correlations).map((c) => (
                    <tr key={`${c.a}:${c.b}`}>
                      <td>{asset(c.a)?.symbol}</td>
                      <td>{asset(c.b)?.symbol}</td>
                      <td className={Math.abs(c.value) > 0.7 ? "lime" : ""}>
                        {fmt(c.value, 2)}
                      </td>
                      <td>{c.samples}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty
              title="Not enough price history to compare yet"
              text={`We need at least ${selectedCorrelationPeriod.minimum} matching daily price changes for two assets within this period. Try a longer range. An administrator can check the latest price update or any connection issues.`}
              action={
                user?.role === "ADMIN" ? (
                  <Link className="button" href="/dashboard/source-status">
                    Check data status
                  </Link>
                ) : undefined
              }
            />
          )}
          {pager("correlations", a.correlations.length)}
        </Panel>
      </>
    );
  }
  function proofPage() {
    return (
      <>
        <div className="filters spaced">
          <label className="small muted" htmlFor="proof-asset">
            Evidence scope
          </label>
          <select
            id="proof-asset"
            className="select"
            value={query.get("assetId") ?? ""}
            onChange={(e) => {
              const q = new URLSearchParams(query.toString());
              q.delete("theme");
              if (e.target.value) q.set("assetId", e.target.value);
              else q.delete("assetId");
              router.push(`/dashboard/proof?${q.toString()}`);
            }}
          >
            <option value="">All assets</option>
            {assets
              .filter((x) => a.consensus.some((c) => c.assetId === x.id))
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.symbol} · {x.name}
                </option>
              ))}
          </select>
          <select
            className="select"
            aria-label="Proof theme"
            value={query.get("theme") ?? ""}
            onChange={(e) => {
              const q = new URLSearchParams(query.toString());
              q.delete("assetId");
              if (e.target.value) q.set("theme", e.target.value);
              else q.delete("theme");
              router.push(`/dashboard/proof?${q.toString()}`);
            }}
          >
            <option value="">All themes</option>
            {a.exposure.map((t) => (
              <option key={t.theme} value={t.theme}>
                {themeLabel(t.theme)}
              </option>
            ))}
          </select>
        </div>
        <div className="notice">
          Historical scores only use outcomes known before the next call.
          Centaur signal comparisons use recorded snapshots; current signals are
          never substituted for historical ones. Samples may overlap and are not
          independent trials.
        </div>
        <Panel
          title="Historical results"
          subtitle={`${a.window} fixed-window returns · Fees, funding and sizing excluded`}
          action={
            <button
              className="button small"
              onClick={() =>
                download("proof", {
                  records: a.proof,
                  calibration: a.calibration,
                })
              }
            >
              <Download size={12} />
              Export record
            </button>
          }
        >
          {!a.proof.length && (
            <Empty
              title="Historical evidence is still building"
              text="Evaluated calls will appear when enough qualifying history and forward price data are available."
            />
          )}
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>SIGNAL / COHORT</th>
                  <th>SAMPLES</th>
                  <th>HIT RATE</th>
                  <th>95% INTERVAL</th>
                  <th>AVERAGE RETURN</th>
                </tr>
              </thead>
              <tbody>
                {pageRows("history", a.proof).map((p) => (
                  <tr key={p.name}>
                    <td>{p.name}</td>
                    <td>{p.samples}</td>
                    <td className={p.samples ? "lime" : "muted"}>
                      {percent(p.hitRate, 1)}
                    </td>
                    <td>
                      {p.interval
                        ? `${fmt(p.interval[0], 1)}–${fmt(p.interval[1], 1)}%`
                        : "Not enough history"}
                    </td>
                    <td>{percent(p.averageReturn, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pager("history", a.proof.length)}
        </Panel>
        <div className="equal-col section-gap">
          <Panel
            title="Does reputation predict the next call?"
            subtitle="Prior score bucket versus next-call hit rate"
          >
            <div className="chart-wrap">
              <CalibrationChart data={a.calibration} />
            </div>
            <div className="panel-body">
              <p className="help">
                This score is a relative reputation measure, not a forecast
                probability. Counts per bucket:{" "}
                {a.calibration
                  .map((x) => `${x.bucket}: ${x.samples}`)
                  .join(" · ")}
              </p>
            </div>
          </Panel>
          <Panel
            title="How we check past results"
            subtitle="The checks and limits behind these results."
          >
            <div className="panel-body">
              {[
                "A score must exist before the call it predicts.",
                "Unknown and immature returns remain unscored.",
                "Baselines are preserved as they were observed.",
                "Every logged alert stays visible, including misses.",
                "Non-directional warnings have no manufactured hit rate.",
              ].map((s) => (
                <div className="setup-step" key={s}>
                  <span>{s}</span>
                  <Check size={13} className="lime" />
                </div>
              ))}
              <Link className="text-link" href="/dashboard/methodology">
                Read the full method
              </Link>
            </div>
          </Panel>
        </div>
        <Panel
          title="Past alerts and their results"
          subtitle="Alerts stay on the record. Results appear when later price data is available."
        >
          {a.alerts.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>LOGGED</th>
                    <th>FINDING</th>
                    <th>HORIZON</th>
                    <th>OUTCOME</th>
                    <th>STATUS</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows(
                    "alerts",
                    a.alerts.filter((x) => x.window === a.window),
                  ).map((f) => (
                    <tr key={f.id}>
                      <td>{date(f.loggedAt)}</td>
                      <td>
                        <Link
                          href={`/dashboard/reports/${encodeURIComponent(f.id)}`}
                        >
                          {f.title}
                        </Link>
                      </td>
                      <td>{f.window}</td>
                      <td
                        className={
                          Number(f.outcome) > 0
                            ? "green"
                            : f.outcome !== null
                              ? "red"
                              : "muted"
                        }
                      >
                        {percent(f.outcome, 2)}
                      </td>
                      <td>
                        <span className="badge neutral">
                          {f.outcome !== null
                            ? "EVALUATED"
                            : !f.direction
                              ? "NON-DIRECTIONAL"
                              : !f.entryPrice
                                ? "NO ENTRY MARK"
                                : "AWAITING FORWARD MARK"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty
              title="The live record starts with the first alert"
              text="Past performance is never invented. Each new signal is timestamped and evaluated after its horizon."
            />
          )}
          {pager(
            "alerts",
            a.alerts.filter((x) => x.window === a.window).length,
          )}
        </Panel>
      </>
    );
  }
  function reportsPage() {
    if (detail) {
      const f = selectedFinding;
      if (!f)
        return (
          <Empty
            title="Report not found"
            text="We couldn’t find a saved report for this link. Browse all reports to find another market update."
            action={
              <Link className="button" href="/dashboard/reports">
                All reports
              </Link>
            }
          />
        );
      const archived = a.alerts.find((x) => x.id === f.id)?.evidence;
      const c =
          archived?.consensus ??
          a.consensus.find((c) => c.assetId === f.assetId),
        record = a.proof.find((p) => p.name === `Alert · ${f.kind}`);
      return (
        <article className="report-detail">
          <span className="badge">{findingLabel(f.kind)}</span>
          <h1 className="section-title">{f.title}</h1>
          <p>{readableSummary(f.summary)}</p>
          <p className="help">
            {archived
              ? "Scores and consensus preserved at the time this alert was logged."
              : "Live evidence view · Scores and positioning reflect the latest sync."}
          </p>
          <div className="row spaced">
            <button
              className="button small"
              disabled={savedState !== "unsaved" || saving}
              onClick={async () => {
                setSaving(true);
                try {
                  const response = await fetch("/api/user/saved", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ id: f.id }),
                  });
                  if (response.status === 401) {
                    router.push(
                      "/login?next=" +
                        encodeURIComponent(pathname + "?" + query.toString()),
                    );
                    return;
                  }
                  if (!response.ok) throw Error();
                  setSavedState("saved");
                  notify("Report saved to your account");
                } catch {
                  notify("Unable to save report. Please retry.", true);
                } finally {
                  setSaving(false);
                }
              }}
            >
              {savedState === "saved" ? (
                <BookmarkCheck size={15} />
              ) : (
                <Bookmark size={15} />
              )}
              {saving
                ? "Saving…"
                : savedState === "saved"
                  ? "Saved to your reports"
                  : savedState === "loading"
                    ? "Checking saved reports…"
                    : savedState === "error"
                      ? "Saved status unavailable"
                      : "Save report"}
            </button>
            <button
              className="button small"
              onClick={() =>
                copy(`${location.origin}/reports/${encodeURIComponent(f.id)}`)
              }
            >
              <Copy size={12} />
              Copy report link
            </button>
            <a
              className="button small"
              href={`/api/cards/${encodeURIComponent(f.id)}`}
              download
            >
              <Download size={12} />
              Download X card
            </a>
          </div>
          {c && (
            <div className="split-reading spaced">
              <Reading label="Raw consensus" value={c.raw} />
              <Reading label="Centaur smart money" value={c.smart} />
              <Reading label="CROWDZERO" value={c.weighted} />
            </div>
          )}
          {c?.crux && (
            <Panel
              title="The opposing view"
              subtitle="Opposing thesis argument supplied by Centaur"
            >
              <div className="panel-body">
                <div className="quote">{c.crux}</div>
              </div>
            </Panel>
          )}
          <Panel
            title="Traders behind this update"
            subtitle="Open a profile to inspect the score and source evidence"
            className="section-gap"
          >
            {f.traderIds.length ? (
              f.traderIds.map((id) => {
                const t =
                    archived?.traders.find((t) => t.id === id) ?? trader(id),
                  r = archived?.traders.find((t) => t.id === id) ?? rep(id);
                return (
                  <Link
                    className="leader-row"
                    href={`/dashboard/traders/${id}`}
                    key={id}
                  >
                    <EntityAvatar
                      src={trader(id)?.avatarUrl}
                      name={t?.name || "Unknown trader"}
                    />
                    <span className="grow">
                      {t?.name ?? `Trader #${id}`}
                      <span className="cell-label">
                        {r?.calls ?? 0} scored calls · {percent(r?.integrity)}{" "}
                        record quality
                      </span>
                    </span>
                    <span className="lime">{fmt(r?.score, 1)}</span>
                    {r && <Badge verified={r.verified} />}
                  </Link>
                );
              })
            ) : (
              <div className="panel-body">
                <p className="help">
                  This is an aggregate exposure finding. Inspect the Exposure
                  Map for the underlying assets and position counts.
                </p>
              </div>
            )}
          </Panel>
          <Panel title="Has this kind of alert worked?" className="section-gap">
            <div className="panel-body">
              {record?.samples ? (
                <>
                  <p className="help">
                    {percent(record.hitRate, 1)} positive outcomes across{" "}
                    {record.samples} evaluated alerts. The 95% interval is{" "}
                    {record.interval?.map((x) => fmt(x, 1)).join("–")}%.
                    Overlapping signals are not independent.
                  </p>
                  <Link href="/dashboard/proof" className="text-link">
                    Inspect the complete track record
                  </Link>
                </>
              ) : (
                <p className="help">
                  No evaluated sample is available yet for this alert type. This
                  finding makes no historical accuracy claim.
                </p>
              )}
            </div>
          </Panel>
          {f.eventId && (
            <Panel title="Original evidence" className="section-gap">
              <div className="panel-body">
                {(() => {
                  const e = (archived?.events ?? a.raw.events).find(
                      (e) => e.id === f.eventId,
                    ),
                    m = (archived?.messages ?? a.raw.messages).find(
                      (m) => m.id === e?.messageId,
                    );
                  return m ? (
                    <div className="quote">
                      {plainText(
                        m.source.preview?.text ?? "Source text unavailable",
                      )}
                      {safeUrl(m.source.preview?.url) && (
                        <small>
                          <a
                            className="text-link"
                            href={safeUrl(m.source.preview?.url)!}
                            target="_blank"
                            rel="noreferrer"
                          >
                            View original post <ExternalLink size={12} />
                          </a>
                        </small>
                      )}
                    </div>
                  ) : (
                    <p className="help">
                      Source event #{f.eventId}. The original message is not
                      available in the current permitted sample.
                    </p>
                  );
                })()}
              </div>
            </Panel>
          )}
          <div className="notice">
            This is an analytical warning to investigate, not a trade
            instruction. Public posts are weaker evidence than independently
            verified execution. Position sizes and leverage are unknown.
          </div>
        </article>
      );
    }
    const rows = a.findings.filter(
      (f) =>
        `${f.title} ${readableSummary(f.summary)}`
          .toLowerCase()
          .includes(searchLower) &&
        (filter === "all" || f.kind === filter),
    );
    return (
      <>
        <div className="filters spaced">
          <input
            className="input"
            aria-label="Search reports"
            placeholder="Search intelligence…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="select"
            aria-label="Finding type"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">All findings</option>
            {[
              "divergence",
              "consensus-break",
              "crowding",
              "reversal",
              "increase",
              "thesis",
            ].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </div>
        {rows.length ? (
          <div className="report-grid">
            {pageRows("reports", rows).map((f) => (
              <motion.div
                key={f.id}
                initial={reduced ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <Link
                  className="panel report-card"
                  href={`/dashboard/reports/${encodeURIComponent(f.id)}`}
                >
                  <span className="badge">{findingLabel(f.kind)}</span>
                  <h2>{f.title}</h2>
                  <p>{readableSummary(f.summary)}</p>
                  <div className="meta">
                    <span>
                      {date(f.at)} · {f.traderIds.length} traders
                    </span>
                    <span>View details</span>
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>
        ) : (
          <Panel title="Market updates">
            <Empty
              title="No matching findings"
              text="The engine publishes findings only when the live evidence meets its thresholds. Try another filter or check back after the next sync."
            />
          </Panel>
        )}
        {pager("reports", rows.length)}
      </>
    );
  }
  function integrationsPage() {
    return (
      <div className="method">
        <section>
          <span className="eyebrow">THE TRUST CHECK FOR AGENTS</span>
          <h2>Four tools. Evidence before action.</h2>
          <p>
            Use the Streamable HTTP MCP endpoint, a local stdio server, or REST.
            Responses include sample sizes, coverage and the observation
            timestamp.
          </p>
          <pre className="code-block">{`{\n  "mcpServers": {\n    "crowdzero": {\n      "url": "${origin}/api/mcp"\n    }\n  }\n}`}</pre>
          <button
            className="button small section-gap"
            onClick={() => copy(`${location.origin}/api/mcp`)}
          >
            <Copy size={12} />
            Copy MCP endpoint
          </button>
        </section>
        {[
          [
            "get_trader_score",
            "GET /api/v1/traders/123",
            "Score, Verified status, integrity, specialist scores and call history.",
          ],
          [
            "get_consensus",
            "GET /api/v1/consensus/BTC",
            "Raw, Centaur smart money, weighted consensus and thesis crux.",
          ],
          [
            "check_exposure",
            "GET /api/v1/exposure?traderIds=123,456",
            "Theme overlap and measured correlations. All exposure units are position counts.",
          ],
          [
            "get_signal_record",
            "GET /api/v1/proof?window=7D",
            "Historical hit rates, average returns, sample sizes and 95% intervals.",
          ],
        ].map(([name, route, desc]) => (
          <section key={name}>
            <h2>
              <code>{name}</code>
            </h2>
            <p>{desc}</p>
            <pre className="code-block">{route}</pre>
          </section>
        ))}
        <section>
          <h2>elizaOS and Virtuals</h2>
          <p>
            The repository includes an elizaOS plugin under integrations/elizaos
            and a Virtuals GAME custom function template under
            integrations/virtuals. Both call the same live REST endpoints.
            Framework credentials and platform registration belong to your
            deployment.
          </p>
          <p>
            Run the local MCP server with <code>npm run mcp</code>. It reads
            from the same MongoDB database as the web app.
          </p>
        </section>
        <section>
          <h2>Telegram alerts</h2>
          <p>
            After configuring the bot, send <code>/start</code>, then{" "}
            <code>/follow trader 123</code>, <code>/follow asset 1</code>, or{" "}
            <code>/follow theme AI &amp; semiconductors</code>. Use{" "}
            <code>/consensus BTC</code> or <code>/score 123</code> for an
            evidence check. <code>/stop</code> pauses your personal alerts.
          </p>
        </section>
      </div>
    );
  }
  function settingsPage() {
    const channels = status?.channels as Record<string, boolean> | undefined;
    return (
      <>
        <div className="settings-grid">
          <Panel
            title="Data connections"
            subtitle="Credentials are read on the server and never sent to the browser"
          >
            <div className="panel-body">
              {[
                [
                  "Centaur API",
                  dataState.measured ? "Data synced" : dataState.title,
                ],
                [
                  "Database",
                  status?.storage === "mongodb"
                    ? "Connected"
                    : dataState.kind === "unavailable"
                      ? dataState.title
                      : "Connection not verified",
                ],
                [
                  "Historical prices",
                  !dataState.measured
                    ? "Unavailable"
                    : a.raw.coverage.find((c) => c.resource === "prices")?.rows
                      ? `${a.raw.coverage.find((c) => c.resource === "prices")?.rows} daily marks`
                      : "Not configured",
                ],
                [
                  "External theme map",
                  a.raw.coverage.find((c) => c.resource === "themes")?.rows
                    ? "Connected"
                    : "Curated local taxonomy",
                ],
              ].map(([label, value]) => (
                <div className="setup-step" key={label}>
                  <span>{label}</span>
                  <span className="badge neutral">{value}</span>
                </div>
              ))}
              <p className="help">
                Set connection values in .env.local for development and your
                host’s secret manager in production. MongoDB is required in
                production.
              </p>
            </div>
          </Panel>
          <Panel
            title="Publication channels"
            subtitle="Publishing is explicit and controlled by server configuration"
          >
            <div className="panel-body">
              {[
                ["Telegram bot", channels?.telegram],
                ["X publishing", channels?.x],
                ["Automatic publication enabled", channels?.publishing],
              ].map(([name, on]) => (
                <div className="setup-step" key={String(name)}>
                  <span>{name}</span>
                  <span className={`badge ${on ? "" : "neutral"}`}>
                    {on === undefined
                      ? "UNAVAILABLE"
                      : on
                        ? "CONFIGURED"
                        : "DISABLED"}
                  </span>
                </div>
              ))}
              <p className="help">
                X requires a user access token with write permission. Telegram
                needs a bot token, webhook secret, and channel access.
                Share-card downloads work without X credentials.
              </p>
            </div>
          </Panel>
          <Panel
            title="Source operations"
            subtitle="Synchronization is managed by authorized operators"
          >
            <div className="panel-body">
              <p className="help">
                Last completed sync:{" "}
                {dataState.measured ? a.raw.syncedAt : "Unavailable"}
              </p>
              <Link className="text-link" href="/admin">
                Administration
              </Link>
            </div>
          </Panel>
        </div>
        <Panel
          title="Source coverage"
          subtitle="Incomplete selections remain visible rather than silently treated as the full universe"
          className="section-gap"
        >
          {a.raw.coverage.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>RESOURCE</th>
                    <th>ROWS</th>
                    <th>COMPLETENESS</th>
                    <th>DETAIL</th>
                  </tr>
                </thead>
                <tbody>
                  {a.raw.coverage.map((c, i) => (
                    <tr key={`${c.resource}:${i}`}>
                      <td>{c.resource}</td>
                      <td>{fmt(c.rows)}</td>
                      <td>
                        <span
                          className={`badge ${c.complete ? "" : "warning"}`}
                        >
                          {c.complete ? "COMPLETE" : "PARTIAL / UNAVAILABLE"}
                        </span>
                      </td>
                      <td>{c.error ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty
              title="No sync has completed"
              text="Run npm run sync with your configured Centaur and MongoDB credentials to begin."
            />
          )}
        </Panel>
      </>
    );
  }
  const content =
    page === "overview" ? (
      overview()
    ) : page === "traders" ? (
      traderPage()
    ) : page === "consensus" ? (
      consensusPage()
    ) : page === "exposure" ? (
      exposurePage()
    ) : page === "proof" ? (
      proofPage()
    ) : page === "reports" ? (
      reportsPage()
    ) : page === "methodology" ? (
      <Methodology />
    ) : page === "integrations" ? (
      integrationsPage()
    ) : (
      settingsPage()
    );
  return (
    <>
      {detail && (
        <Link
          className="back-link"
          href={
            previousPath ||
            (query.get("from") === "saved"
              ? "/dashboard/saved"
              : query.get("from") === "following"
                ? "/dashboard/following"
                : "/dashboard/" + page) +
              "?window=" +
              a.window
          }
        >
          <ArrowLeft size={16} />
          Back to{" "}
          {previousPath?.split("?")[0] === "/dashboard/saved" ||
          query.get("from") === "saved"
            ? "saved reports"
            : previousPath?.split("?")[0] === "/dashboard/following" ||
                query.get("from") === "following"
              ? "following"
              : previousPath?.split("?")[0] === "/dashboard"
                ? "overview"
                : names[
                    previousPath?.split("/")[2]?.split("?")[0] || page
                  ]?.toLowerCase() || "previous page"}
        </Link>
      )}
      <div className="page-head">
        <div>
          <span className="eyebrow">
            <span className="dot" />
            {detail ? "TAKE A CLOSER LOOK" : "YOUR MARKET OVERVIEW"}
          </span>
          <h1>{names[page]}</h1>
          <p className="subtitle">{descriptions[page]}</p>
        </div>
        <div className="head-actions">
          {!["settings", "methodology", "integrations"].includes(page) && (
            <div className="windows" aria-label="Evaluation horizon">
              {(["1D", "7D", "30D"] as Window[]).map((w) => (
                <Link
                  key={w}
                  href={windowUrl(w)}
                  className={a.window === w ? "active" : ""}
                >
                  {w}
                </Link>
              ))}
            </div>
          )}
          <RefreshButton
            label="Refresh workspace"
            onRefresh={() => {
              router.refresh();
            }}
          />
        </div>
      </div>
      <WorkspaceContext page={page} compact={hasData || !!detail} />
      {followsError && (
        <div className="status-strip error" role="alert">
          <span>We couldn’t load your followed traders.</span>
          <button className="button small" onClick={retryFollows}>
            Try again
          </button>
        </div>
      )}
      <WorkspaceDataNotice state={dataState} syncedAt={a.raw.syncedAt} />
      {hasData &&
        a.raw.coverage.some(
          (c) =>
            !c.complete &&
            ["events", "positions", "openPositions"].includes(c.resource),
        ) && (
          <div className="status-strip warn">
            <Activity size={13} />
            <span>
              Source history or current positioning is incomplete. Scores and
              consensus describe the retrieved sample.
            </span>
            {user?.role === "ADMIN" && (
              <Link href="/dashboard/source-status">Inspect coverage</Link>
            )}
          </div>
        )}
      {dataState.measured &&
        search &&
        !["traders", "consensus", "reports"].includes(page) && (
          <Panel title="Search results" className="search-results">
            <div className="follow-picker">
              {traders
                .filter((t) => t.name.toLowerCase().includes(searchLower))
                .slice(0, 8)
                .map((t) => (
                  <Link
                    className="button small"
                    key={t.id}
                    href={`/dashboard/traders/${t.id}`}
                  >
                    {t.name}
                  </Link>
                ))}
              {assets
                .filter((x) =>
                  `${x.name} ${x.symbol}`.toLowerCase().includes(searchLower),
                )
                .slice(0, 8)
                .map((x) => (
                  <Link
                    className="button small"
                    key={x.id}
                    href={`/dashboard/consensus/${x.id}`}
                  >
                    {x.symbol}
                  </Link>
                ))}
            </div>
          </Panel>
        )}
      <motion.div
        key={page + detail + a.window}
        className={`analytical-view view-${page} ${detail ? "view-detail" : ""}`}
        initial={reduced ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
      >
        {!dataState.measured &&
        !["settings", "methodology", "integrations"].includes(page) ? (
          <>
            {page === "overview" && (
              <div className="stats-grid">
                {[
                  { label: "TRACKED TRADERS", icon: Users },
                  { label: "VERIFIED TRADERS", icon: ShieldCheck },
                  { label: "OPEN POSITIONS", icon: Layers3 },
                  { label: "ACTIVE FINDINGS", icon: Radio },
                ].map((item) => (
                  <Stat
                    key={item.label}
                    label={item.label}
                    value="—"
                    foot="Measurement unavailable"
                    icon={item.icon}
                  />
                ))}
              </div>
            )}
            <Panel title={dataState.title}>
              <Empty
                title="Evidence is not available for this request"
                text={dataState.description}
              />
            </Panel>
          </>
        ) : (
          content
        )}
      </motion.div>

      <AnimatePresence>
        {toast && (
          <motion.div
            role={toast.error ? "alert" : "status"}
            className={`toast ${toast.error ? "error" : ""}`}
            initial={reduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 1 } : { opacity: 0, y: 12 }}
          >
            {toast.error ? <Activity size={15} /> : <CheckCircle2 size={15} />}{" "}
            {toast.text}
            <button
              className="button ghost small"
              aria-label="Dismiss notification"
              onClick={() => setToast(null)}
            >
              <X size={12} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function ExposureNetwork({
  themes,
  assets,
}: {
  themes: Analysis["exposure"];
  assets: Asset[];
}) {
  const shown = themes.slice(0, 6);
  if (!shown.length)
    return (
      <Empty
        title="The network needs positions"
        text="Each line will connect a real asset to its shared theme."
      />
    );
  const center = { x: 340, y: 190 };
  return (
    <svg
      className="network"
      viewBox="0 0 680 380"
      role="img"
      aria-label="Network connecting assets to themes"
    >
      <circle
        cx={center.x}
        cy={center.y}
        r="112"
        fill="none"
        stroke="#2f3d2b"
        strokeDasharray="3 8"
      />
      <circle
        cx={center.x}
        cy={center.y}
        r="30"
        fill="#27351e"
        stroke="#6c8147"
      />
      <text
        x={center.x}
        y={center.y + 4}
        textAnchor="middle"
        fill="#d8ff62"
        fontSize="9"
      >
        EXPOSURE
      </text>
      {shown.map((t, i) => {
        const angle = (i / shown.length) * Math.PI * 2 - Math.PI / 2,
          x = center.x + Math.cos(angle) * 150,
          y = center.y + Math.sin(angle) * 115;
        return (
          <g key={t.theme}>
            <line
              x1={center.x}
              y1={center.y}
              x2={x}
              y2={y}
              stroke="#586a3c"
              strokeWidth={Math.max(1, t.share / 15)}
            />
            <circle
              cx={x}
              cy={y}
              r={15 + t.share / 7}
              fill="#26351d"
              stroke="#9db95d"
            />
            <text
              x={x}
              y={y + 4}
              textAnchor="middle"
              fill="#d8ff62"
              fontSize="10"
            >
              {t.positions}
            </text>
            <text
              x={x}
              y={y + 45}
              textAnchor="middle"
              fill="#c2cbb7"
              fontSize="9"
            >
              {themeLabel(t.theme).slice(0, 25)}
            </text>
            {t.assets.slice(0, 4).map((id, j) => {
              const angle2 = angle + (j - 1.5) * 0.25,
                ax = center.x + Math.cos(angle2) * 255,
                ay = center.y + Math.sin(angle2) * 160;
              return (
                <g key={id}>
                  <line x1={x} y1={y} x2={ax} y2={ay} stroke="#3b4b32" />
                  <circle
                    cx={ax}
                    cy={ay}
                    r="13"
                    fill="#1e2a1c"
                    stroke="#556443"
                  />
                  <text
                    x={ax}
                    y={ay + 3}
                    textAnchor="middle"
                    fill="#b8c7a3"
                    fontSize="7"
                  >
                    {assets.find((a) => a.id === id)?.symbol.slice(0, 5) ?? id}
                  </text>
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}
function Methodology() {
  return (
    <div className="method">
      <section>
        <span className="eyebrow">TRANSPARENT BY DESIGN</span>
        <h2>Who beats the crowd?</h2>
        <p>
          Every trader begins at 50. CROWDZERO adapts the proposal’s
          Credence-style squared-error comparison to public trading calls. The
          crowd’s positioning is a proxy for belief, not a market-implied
          probability. The resulting score is a reputation index, not a
          probability of winning.
        </p>
        <pre className="formula">
          {
            "Δ = 5 × [(m − y)² − (c − y)²]\nscore = clamp(score + Δ × integrity × age, 0, 100)\nage = 0.5 ^ (call_age_days / 90)"
          }
        </pre>
        <p>
          <code>m</code> is the share of eligible peer traders holding the same
          side immediately before the entry. The subject trader is excluded. A
          peer holding both directions contributes half to each side. No
          reconstructable peers means the call is unscored.
        </p>
        <p>
          <code>c</code> starts at 0.65. An eligible increase raises it to 0.75;
          an increase plus matching thesis evidence raises it to 0.85. Only
          timestamped evidence available by the evaluation cutoff is eligible.
          Conviction is inferred, never stated confidence.
        </p>
        <p>
          <code>y</code> is 1 for a positive direction-adjusted fixed-window
          return, otherwise 0. Select 1D, 7D, or 30D. Only Centaur returns
          marked ready and mature at evaluation time are scored.
        </p>
        <p>
          Retrospective opens receive weight 0.25. Assumed and auto-generated
          opens are excluded. Calls age with a 90-day half-life. The score is
          recomputed from retrieved history, in entry order, with a floor of 0
          and a ceiling of 100.
        </p>
        <p>
          Verified requires a score of at least 80 and at least 25 scored calls.
          The badge describes this rule; it does not verify actual brokerage
          execution.
        </p>
      </section>
      <section>
        <h2>Integrity, specialists, and consistency</h2>
        <p>
          Integrity is the share of eligible non-assumed, non-generated opening
          calls that were live rather than retrospective. Unknown evidence is
          not silently labelled live.
        </p>
        <p>
          Asset and theme specialist scores use the same formula. Consensus uses
          an asset specialist score once it has at least five scored calls;
          otherwise it uses the trader’s overall score. All selected scores
          weight traders continuously.
        </p>
        <p>
          Consistency is the standard deviation of scores calculated on up to
          four non-overlapping 90-day call cohorts. Insufficient cohorts produce
          no value.
        </p>
      </section>
      <section>
        <h2>Three consensus readings</h2>
        <p>
          Raw consensus counts distinct peer traders, with hedged traders split
          equally. CROWDZERO uses the same population and weights it by
          reputation. Centaur smart long share is derived from its smart-group
          long and short counts; its net percentage is a separate metric with a
          different denominator.
        </p>
        <p>
          Divergence findings require at least three positioned traders and a
          gap of 10 percentage points. A consensus-break finding requires at
          least 15 points of movement against a snapshot at least six hours
          earlier. These are transparent product thresholds, not statistically
          optimized trading rules.
        </p>
        <p>
          Arguments and debate cruxes come from Centaur theses. Missing
          counterarguments remain missing. Original source text is treated as
          untrusted data and displayed as plain text.
        </p>
      </section>
      <section>
        <h2>Exposure in honest units</h2>
        <p>
          Every open position counts once. CROWDZERO cannot calculate capital
          weights, leverage, dollar PnL, or portfolio risk because Centaur does
          not provide sizes. Curated theme mappings and optional external
          mappings are classifications, not measured correlations.
        </p>
        <p>
          Measured correlations use aligned log returns over a 90-day lookback
          and require at least 30 matching observation intervals. They are
          unavailable until price history is configured. Assets sharing a theme
          can have different correlations.
        </p>
      </section>
      <section>
        <h2>Proof without future data</h2>
        <p>
          Next-call tests calculate each prior score using only outcomes that
          matured strictly before the next call. Age weights are evaluated at
          that prior time. Retrospective calls enter the reconstructed timeline
          no earlier than their available source-message timestamp.
        </p>
        <p>
          Historical event reconstructions are sensitive to missing early opens,
          source edits, deleted content, and later provider corrections.
          Source-message hydration and event coverage are reported. These tests
          are reconstruction-based; the forward alert log is the stronger
          prospective record.
        </p>
        <p>
          Consensus and Centaur baseline comparisons use immutable, timestamped
          snapshots and captured marks. A forward mark must arrive within six
          hours of the target horizon. CROWDZERO does not infer a historical
          asset price from unrelated position returns. One sample per asset per
          UTC day is retained, but overlapping horizons remain dependent.
        </p>
        <p>
          Scorecard intervals are 95% Wilson intervals for observed hit counts.
          They do not account for dependence, selection effects, or multiple
          comparisons. Fixed-window outcomes exclude fees, funding and sizing.
          Non-directional findings are logged without inventing a hit rate.
        </p>
        <p>
          Every alert is stored before its outcome is evaluated. Misses remain
          on the public record. Missing forward marks remain pending rather than
          becoming zero returns.
        </p>
      </section>
      <section>
        <h2>Data, corrections, and limits</h2>
        <p>
          Centaur REST v2 supplies events, positions, trader statistics, assets,
          messages, theses, and Position Intelligence baselines. Signed webhooks
          enter a durable queue; a worker reconciles with REST and computes
          snapshots. Full reconciliation refreshes the configured history
          window.
        </p>
        <p>
          The initial history window is 90 days. Crowd reconstruction is
          left-censored at that boundary, so it can omit older positions.
          Current open books come from the unbounded open-position endpoint. API
          pagination and missing permissions appear in workspace coverage.
        </p>
        <p>
          Public posts provide weaker evidence than wallet-signed, timestamped
          execution. No CROWDZERO score removes that gap. Historical skill may
          not persist.
        </p>
        <div className="notice">
          Before publicly deploying stored Centaur data or derived scores,
          confirm the permitted use with Centaur. This application includes no
          claim that challenge access overrides the data licence.
        </div>
        <p>
          <a
            className="text-link"
            href="https://docs.centaur.io"
            target="_blank"
            rel="noreferrer"
          >
            Centaur data documentation <ExternalLink size={12} />
          </a>
        </p>
      </section>
    </div>
  );
}
