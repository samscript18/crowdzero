"use client";
import { findingLabel, readableSummary, themeLabel } from "@/lib/display-copy";
import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useWorkspace } from "./workspace-shell";
import { Panel, Empty } from "./workspace-components";
import {
  workspaceTitles,
  personalDescriptions,
} from "@/lib/workspace-navigation";
import { WorkspaceContext } from "./workspace-context";
import { EntityAvatar } from "./entity-avatar";
import { RefreshButton } from "./refresh-button";
import { Pagination } from "./pagination";
import {
  ArrowUpRight,
  BookmarkCheck,
  Bell,
  Layers3,
  Trash2,
  Check,
  SlidersHorizontal,
  Users,
  Search,
  Network,
} from "lucide-react";
import { AccountSettings } from "./account-settings";
type Row = {
  id: string;
  name?: string;
  avatarUrl?: string | null;
  reportedAt?: string;
  entries?: { type: string; id: string }[];
  createdAt?: string;
  title?: string;
  readAt?: string;
  score?: number;
  calls?: number;
  integrity?: number;
  summary?: string;
  href?: string;
};
export function PersonalWorkspace({ page }: { page: string }) {
  const resource = (
    {
      following: "following",
      watchlist: "watchlists",
      saved: "saved",
      notifications: "notifications",
      alerts: "preferences",
      "my-exposure": "exposure",
      account: "profile",
    } as Record<string, string>
  )[page];
  const { search, setSearch, refreshNotifications } = useWorkspace();
  const router = useRouter(),
    pathname = usePathname(),
    query = useSearchParams();
  const [phase, setPhase] = useState<
    "loading" | "ready" | "error" | "restricted"
  >("loading");
  const [rows, setRows] = useState<Row[]>([]),
    [message, setMessage] = useState("Loading…"),
    [data, setData] = useState<Record<string, unknown>>({}),
    [pending, setPending] = useState(false);
  const loadVersion = useRef(0);
  const refreshCurrentPage = useRef(() => {});
  const [cursorPages, setCursorPages] = useState<string[]>([""]);
  const [collectionPage, setCollectionPage] = useState(1);
  const [riskPage, setRiskPage] = useState(1);
  const [editingAlerts, setEditingAlerts] = useState(false);
  const [notificationFilter, setNotificationFilter] = useState<
    "all" | "unread"
  >("all");
  function dayLabel(value?: string) {
    const date = value ? new Date(value) : null;
    return date && Number.isFinite(date.getTime())
      ? date.toLocaleDateString("en-GB", {
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      : "Date unavailable";
  }
  function validDate(value?: string) {
    return !!value && Number.isFinite(new Date(value).getTime());
  }

  async function load(
    cursor = cursorPages[collectionPage - 1] || "",
    refresh = true,
  ) {
    const version = ++loadVersion.current;
    try {
      const r = await fetch(
        "/api/user/" +
          resource +
          "?limit=12" +
          (page === "notifications"
            ? "&status=" +
              notificationFilter +
              (refresh ? "" : "&refresh=false")
            : "") +
          (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""),
      );
      if (version !== loadVersion.current) return false;
      if (r.status === 401) {
        router.replace(
          "/login?next=" +
            encodeURIComponent(
              pathname + (query.size ? "?" + query.toString() : ""),
            ),
        );
        return;
      }
      if (r.status === 403) {
        setPhase("restricted");
        setRows([]);
        setData({});
        setMessage(
          "Market data is not available for this workspace right now. Your saved items are still there.",
        );
        return;
      }
      if (!r.ok) throw Error();
      const result = await r.json();
      if (version !== loadVersion.current) return false;
      setPhase("ready");
      setData(resource === "preferences" ? result.rows?.[0] || {} : result);
      setRows(result.rows || []);
      setMessage("");
      return true;
    } catch {
      if (version !== loadVersion.current) return false;
      setPhase("error");
      setRows([]);
      setData({});
      setMessage(
        "Account data is temporarily unavailable. Missing results are left blank.",
      );
    }
  }
  useEffect(() => {
    refreshCurrentPage.current = () => void load();
  });
  useEffect(() => {
    setCursorPages([""]);
    setCollectionPage(1);
    void load("");
    const timer =
      page === "notifications"
        ? setInterval(() => refreshCurrentPage.current(), 60000)
        : undefined;
    return () => {
      clearInterval(timer);
      loadVersion.current++;
    };
  }, [page, notificationFilter]);
  async function mutate(body: unknown, method = "POST", target = resource) {
    setPending(true);
    try {
      const r = await fetch("/api/user/" + target, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) throw Error();
      setMessage("Saved.");
      if (resource === "notifications") await refreshNotifications();
      await load();
      if (resource === "preferences") setEditingAlerts(false);
    } catch {
      setMessage("Unable to save changes. Please check your entries.");
    } finally {
      setPending(false);
    }
  }
  function createWatchlist(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void mutate({ name: f.get("name"), entries: [] });
  }
  return (
    <div className={`personal-workspace personal-${page}`}>
      <div className="page-head">
        <div>
          <span className="eyebrow">YOUR WORKSPACE</span>
          <h1>{workspaceTitles[page]}</h1>
          <p className="subtitle">{personalDescriptions[page]}</p>
        </div>
        <RefreshButton
          onRefresh={async () => {
            await load();
          }}
          disabled={pending}
        />
      </div>
      <WorkspaceContext
        page={page}
        compact={["alerts", "account", "notifications"].includes(page)}
      />
      {message && (
        <p
          className={`status-strip ${phase === "error" ? "error" : phase === "restricted" ? "warn" : ""}`}
          role={phase === "error" ? "alert" : "status"}
        >
          {message}
        </p>
      )}
      {page === "notifications" && phase === "ready" && (
        <p className="help mb-4">
          Unread notifications:{" "}
          {typeof data.unread === "number" ? data.unread : "Unavailable"}
        </p>
      )}
      {phase === "loading" ? (
        <div
          className="skeleton-grid"
          aria-busy="true"
          aria-label="Loading personal workspace"
        >
          {[1, 2].map((i) => (
            <div className="skeleton" key={i} />
          ))}
        </div>
      ) : ["error", "restricted"].includes(phase) ? (
        <Panel
          title={
            phase === "restricted"
              ? "Analytical access is restricted"
              : "Account data is unavailable"
          }
        >
          <Empty
            title="We couldn’t load this page"
            text={message}
            action={
              <button className="button" onClick={() => void load()}>
                Retry
              </button>
            }
          />
        </Panel>
      ) : (
        <>
          {page === "account" && <AccountSettings profile={data} />}
          {page === "watchlist" && (
            <form className="workspace-form" onSubmit={createWatchlist}>
              <label>
                Watchlist name
                <input
                  name="name"
                  maxLength={80}
                  required
                  placeholder="For example, traders to watch"
                />
              </label>
              <button disabled={pending} className="button primary">
                Create watchlist
              </button>
            </form>
          )}

          {page === "notifications" && (
            <div
              className="inbox-toolbar"
              role="group"
              aria-label="Filter notifications"
            >
              {(["all", "unread"] as const).map((filter) => (
                <button
                  key={filter}
                  className={notificationFilter === filter ? "active" : ""}
                  aria-pressed={notificationFilter === filter}
                  disabled={pending}
                  onClick={() => {
                    setCursorPages([""]);
                    setCollectionPage(1);
                    setNotificationFilter(filter);
                  }}
                >
                  {filter === "all" ? "All" : "Unread"}
                  <span>
                    {filter === "all"
                      ? String(data.total ?? "—")
                      : String(data.unread ?? "—")}
                  </span>
                </button>
              ))}
              <button
                className="inbox-mark-all"
                disabled={
                  pending ||
                  typeof data.unread !== "number" ||
                  data.unread === 0
                }
                onClick={() => void mutate({ all: true })}
              >
                <Check size={14} aria-hidden="true" />
                Mark all as read
              </button>
            </div>
          )}
          <div className={`personal-collection collection-${page}`}>
            {(page === "alerts" ? [] : rows)
              .filter((row) =>
                [row.name, row.title, row.id]
                  .join(" ")
                  .toLowerCase()
                  .includes(search.toLowerCase()),
              )
              .map((row, index, visibleRows) =>
                page === "notifications" ? (
                  <Fragment key={row.id}>
                    {(index === 0 ||
                      dayLabel(visibleRows[index - 1].createdAt) !==
                        dayLabel(row.createdAt)) && (
                      <h3 className="inbox-day">{dayLabel(row.createdAt)}</h3>
                    )}
                    <article
                      className={`inbox-item ${row.readAt ? "is-read" : "is-unread"}`}
                    >
                      <span className="inbox-icon" aria-hidden="true">
                        <Bell size={17} />
                        {!row.readAt && <span className="inbox-unread-dot" />}
                      </span>
                      <div className="inbox-message">
                        <div className="inbox-title">
                          <h2>{row.title || row.name || "Account update"}</h2>
                          {!row.readAt && (
                            <span className="inbox-unread-label">New</span>
                          )}
                        </div>
                        {row.summary && <p>{readableSummary(row.summary)}</p>}
                        <div className="inbox-actions">
                          {validDate(row.createdAt) ? (
                            <time
                              className="inbox-time"
                              dateTime={new Date(row.createdAt!).toISOString()}
                              title={new Date(row.createdAt!).toLocaleString(
                                "en-GB",
                                { hour12: true, timeZoneName: "short" },
                              )}
                            >
                              {new Date(row.createdAt!).toLocaleTimeString(
                                "en-GB",
                                {
                                  hour: "numeric",
                                  minute: "2-digit",
                                  hour12: true,
                                  timeZoneName: "short",
                                },
                              )}
                            </time>
                          ) : (
                            <span className="inbox-time">Time unavailable</span>
                          )}
                          {row.href?.startsWith("/dashboard/") && (
                            <Link className="text-link" href={row.href}>
                              View details
                            </Link>
                          )}
                          {!row.readAt && (
                            <button
                              className="inbox-mark-read"
                              disabled={pending}
                              onClick={() => void mutate({ id: row.id })}
                            >
                              <Check size={13} aria-hidden="true" />
                              Mark as read
                            </button>
                          )}
                          {row.readAt && (
                            <span className="inbox-read-label">
                              <Check size={12} aria-hidden="true" />
                              Read
                            </span>
                          )}
                        </div>
                      </div>
                    </article>
                  </Fragment>
                ) : (
                  <Panel
                    key={row.id}
                    title={
                      <span className="personal-card-title">
                        {page === "following" ? (
                          <EntityAvatar
                            src={row.avatarUrl}
                            name={row.name || row.id}
                          />
                        ) : (
                          <span className="personal-card-icon">
                            {page === "saved" ? (
                              <BookmarkCheck size={19} />
                            ) : page === "notifications" ? (
                              <Bell size={19} />
                            ) : (
                              <Layers3 size={19} />
                            )}
                          </span>
                        )}
                        <span>
                          {row.name || row.title || row.id}
                          <small>
                            {page === "following"
                              ? "Trader intelligence"
                              : page === "saved"
                                ? "Saved report"
                                : page === "watchlist"
                                  ? `${row.entries?.length || 0} tracked items`
                                  : row.readAt
                                    ? "Read notification"
                                    : "New notification"}
                          </small>
                        </span>
                      </span>
                    }
                    className={`personal-row ${page === "notifications" ? (row.readAt ? "notification-read" : "notification-unread") : ""}`}
                  >
                    <div className="workspace-panel-body">
                      {row.summary && <p>{readableSummary(row.summary)}</p>}
                      {page === "notifications" &&
                        row.href?.startsWith("/dashboard/") && (
                          <Link className="text-link" href={row.href}>
                            View details
                          </Link>
                        )}
                      {page === "following" && (
                        <dl className="follow-metrics">
                          {[
                            ["Score", row.score],
                            ["Past calls", row.calls],
                            ["Record quality", row.integrity],
                          ].map(([label, value]) => (
                            <div key={String(label)}>
                              <dt>{label}</dt>
                              <dd>
                                {typeof value === "number"
                                  ? value.toLocaleString("en-US", {
                                      maximumFractionDigits:
                                        label === "Past calls" ? 0 : 1,
                                    })
                                  : "—"}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      )}
                      {page === "notifications" && (
                        <span className="notification-state">
                          {row.readAt ? "Read" : "New update"}
                        </span>
                      )}
                      {page === "following" && (
                        <Link
                          className="text-link"
                          href={
                            "/dashboard/traders/" +
                            encodeURIComponent(row.id) +
                            "?from=following"
                          }
                        >
                          View trader profile <ArrowUpRight size={14} />
                        </Link>
                      )}
                      {page === "saved" && (
                        <Link
                          className="text-link"
                          href={
                            "/dashboard/reports/" +
                            encodeURIComponent(row.id) +
                            "?from=saved"
                          }
                        >
                          Open saved report <ArrowUpRight size={14} />
                        </Link>
                      )}
                      {page === "watchlist" && (
                        <details className="watchlist-editor">
                          <summary>
                            Edit watchlist <SlidersHorizontal size={14} />
                          </summary>
                          <form
                            className="workspace-form"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const f = new FormData(e.currentTarget);
                              const id = String(f.get("entry") || "").trim();
                              void mutate({
                                id: row.id,
                                name: f.get("name"),
                                entries: [
                                  ...(row.entries || []),
                                  ...(id
                                    ? [{ type: String(f.get("type")), id }]
                                    : []),
                                ],
                              });
                            }}
                          >
                            <label>
                              Name
                              <input
                                name="name"
                                defaultValue={row.name}
                                required
                                maxLength={80}
                              />
                            </label>
                            <label>
                              Entry type
                              <select name="type">
                                <option value="asset">Asset</option>
                                <option value="trader">Trader</option>
                                <option value="theme">Theme</option>
                              </select>
                            </label>
                            <label>
                              Asset ID, trader ID or theme name
                              <input name="entry" maxLength={120} />
                            </label>
                            <p>
                              Find an asset or trader’s ID at the end of its
                              page address. For a theme, use the name shown on
                              the Shared risks page.
                            </p>
                            <button className="button" disabled={pending}>
                              Save watchlist
                            </button>
                          </form>
                        </details>
                      )}
                      {row.entries?.map((e) => (
                        <div className="watchlist-entry" key={e.type + e.id}>
                          <span className="watchlist-entry-kind">{e.type}</span>
                          <span className="watchlist-entry-name">
                            {e.type === "theme" ? themeLabel(e.id) : e.id}
                          </span>
                          {page === "watchlist" && (
                            <button
                              className="button small"
                              disabled={pending}
                              onClick={() =>
                                void mutate({
                                  id: row.id,
                                  name: row.name,
                                  entries: row.entries?.filter(
                                    (entry) =>
                                      entry.type !== e.type ||
                                      entry.id !== e.id,
                                  ),
                                })
                              }
                            >
                              Remove entry
                            </button>
                          )}
                        </div>
                      ))}
                      <button
                        className={`button small ${page === "notifications" ? "" : "remove-item"}`}
                        disabled={
                          pending || (page === "notifications" && !!row.readAt)
                        }
                        onClick={() =>
                          void mutate(
                            { id: row.id },
                            page === "notifications" ? "POST" : "DELETE",
                          )
                        }
                      >
                        {page === "notifications" ? (
                          <Check size={14} />
                        ) : (
                          <Trash2 size={14} />
                        )}
                        {page === "notifications"
                          ? row.readAt
                            ? "Read"
                            : "Mark read"
                          : "Remove"}
                      </button>
                    </div>
                  </Panel>
                ),
              )}
          </div>
          {phase === "ready" &&
            !rows.length &&
            ["following", "watchlist", "saved", "notifications"].includes(
              page,
            ) && (
              <Empty
                icon={
                  page === "following"
                    ? Users
                    : page === "saved"
                      ? BookmarkCheck
                      : page === "watchlist"
                        ? Layers3
                        : Bell
                }
                title={
                  page === "following"
                    ? "Your research starts with a follow"
                    : page === "saved"
                      ? "Keep your best research close"
                      : page === "watchlist"
                        ? "A little focus goes a long way"
                        : "You’re all caught up"
                }
                text={
                  page === "following"
                    ? "Follow traders to collect their track records, market views and shared risks in one place."
                    : page === "saved"
                      ? "Save a market report to revisit its evidence whenever you need it."
                      : page === "watchlist"
                        ? "Create your first watchlist above, then add the traders, assets and themes you want to track."
                        : "Relevant market updates and account notices will appear here. You can choose what you receive in alert preferences."
                }
                action={
                  <Link
                    className="button primary"
                    href={
                      page === "following"
                        ? "/dashboard/traders"
                        : page === "saved"
                          ? "/dashboard/reports"
                          : page === "watchlist"
                            ? "/dashboard/consensus"
                            : "/dashboard/alerts"
                    }
                  >
                    {page === "following"
                      ? "Discover traders"
                      : page === "saved"
                        ? "Explore market reports"
                        : page === "watchlist"
                          ? "Explore assets"
                          : "Manage alert preferences"}
                  </Link>
                }
              />
            )}
          {rows.length > 0 &&
            search &&
            !rows.some((row) =>
              [row.name, row.title, row.id]
                .join(" ")
                .toLowerCase()
                .includes(search.toLowerCase()),
            ) && (
              <Empty
                icon={Search}
                title="No matches in this page"
                text="Try another name or keyword, or clear your search to see this page’s items."
                action={
                  <button className="button" onClick={() => setSearch("")}>
                    Clear search
                  </button>
                }
              />
            )}
          {["following", "watchlist", "saved", "notifications"].includes(
            page,
          ) &&
            (collectionPage > 1 || !!data.next) && (
              <Pagination
                page={collectionPage}
                total={
                  page === "notifications"
                    ? typeof data[
                        notificationFilter === "unread" ? "unread" : "total"
                      ] === "number"
                      ? Number(
                          data[
                            notificationFilter === "unread" ? "unread" : "total"
                          ],
                        )
                      : undefined
                    : undefined
                }
                hasNext={!!data.next}
                busy={pending}
                label={workspaceTitles[page].toLowerCase()}
                onChange={async (nextPage) => {
                  const cursor =
                    nextPage > collectionPage
                      ? String(data.next || "")
                      : cursorPages[nextPage - 1];
                  if (cursor === undefined) return;
                  setPending(true);
                  try {
                    if (!(await load(cursor, false))) return;
                    setCollectionPage(nextPage);
                    setMessage("");
                    setCursorPages((old) => [
                      ...old.slice(0, nextPage - 1),
                      cursor,
                    ]);
                  } catch {
                    setMessage("Unable to load this page. Please retry.");
                  } finally {
                    setPending(false);
                  }
                }}
              />
            )}
          {page === "my-exposure" && (
            <>
              <div className="personal-risk-summary">
                <strong>
                  {String(data.followedTraders ?? "—")}
                  <span>traders followed</span>
                </strong>
                <p>
                  These numbers count positions. They do not show the value or
                  size of your own investments.
                </p>
              </div>
              {Array.isArray(data.themes) &&
                data.themes
                  .slice((riskPage - 1) * 12, riskPage * 12)
                  .map((theme: Record<string, unknown>) => (
                    <Panel
                      key={String(theme.theme)}
                      title={themeLabel(String(theme.theme))}
                    >
                      <div className="workspace-panel-body">
                        <dl className="follow-metrics risk-metrics">
                          {[
                            ["Open positions", theme.positions],
                            ["Long positions", theme.longs],
                            ["Short positions", theme.shorts],
                            ["Traders", theme.traders],
                            ["Verified traders", theme.verified],
                          ].map(([label, value]) => (
                            <div key={String(label)}>
                              <dt>{String(label)}</dt>
                              <dd>
                                {value === null || value === undefined
                                  ? "Not available"
                                  : String(value)}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                    </Panel>
                  ))}
              {Array.isArray(data.themes) && data.themes.length === 0 && (
                <Empty
                  icon={Network}
                  title="No shared risks to show yet"
                  text="Shared themes appear when the traders or assets you track have open positions. An empty result does not measure the size of your investments."
                  action={
                    <Link className="button" href="/dashboard/following">
                      Review followed traders
                    </Link>
                  }
                />
              )}
              {Array.isArray(data.themes) && (
                <Pagination
                  page={riskPage}
                  total={data.themes.length}
                  onChange={setRiskPage}
                  label="shared risks"
                />
              )}
            </>
          )}
          {page === "alerts" && !editingAlerts && (
            <section className="alert-settings-summary panel">
              <div className="panel-head">
                <div>
                  <h2>Your alert preferences</h2>
                  <p>These settings control which updates you receive.</p>
                </div>
                <button
                  className="button"
                  onClick={() => setEditingAlerts(true)}
                >
                  Edit preferences
                </button>
              </div>
              <div className="workspace-panel-body">
                <dl className="preference-summary-grid">
                  <div>
                    <dt>Delivery</dt>
                    <dd>
                      {[
                        data.inApp === true ? "In-app" : "",
                        data.email === true ? "Email" : "",
                        data.telegram === true ? "Telegram" : "",
                      ]
                        .filter(Boolean)
                        .join(", ") || "No channels enabled"}
                    </dd>
                  </div>
                  <div>
                    <dt>Frequency</dt>
                    <dd>
                      {(
                        {
                          immediate: "As updates happen",
                          daily: "Once a day",
                          weekly: "Once a week",
                        } as Record<string, string>
                      )[String(data.frequency || "immediate")] ||
                        String(data.frequency)}
                    </dd>
                  </div>
                  <div>
                    <dt>Quiet hours</dt>
                    <dd>
                      {String(data.quietStart || "22:00")} to{" "}
                      {String(data.quietEnd || "07:00")}
                      <small>{String(data.timezone || "UTC")}</small>
                    </dd>
                  </div>
                  <div>
                    <dt>Minimum trader score</dt>
                    <dd>{String(data.minimumReputation ?? 80)} out of 100</dd>
                  </div>
                  <div>
                    <dt>Minimum gap between views</dt>
                    <dd>
                      {String(data.minimumDivergence ?? 20)} percentage points
                    </dd>
                  </div>
                </dl>
                <h3 className="preference-category-title">
                  Updates you’ve chosen
                </h3>
                <div className="preference-category-list">
                  {(Array.isArray(data.categories)
                    ? data.categories
                    : [
                        "divergence",
                        "consensus-break",
                        "crowding",
                        "reversal",
                        "increase",
                        "thesis",
                        "outcome",
                        "reputation",
                        "security",
                      ]
                  ).map((category) => (
                    <span key={String(category)}>
                      {findingLabel(String(category))}
                    </span>
                  ))}
                  {Array.isArray(data.categories) &&
                    data.categories.length === 0 && (
                      <p>No categories selected.</p>
                    )}
                </div>
                <p className="help">
                  Email and Telegram updates also depend on service availability
                  and your linked account.
                </p>
              </div>
            </section>
          )}
          {page === "alerts" && editingAlerts && (
            <form
              key={JSON.stringify(data)}
              className="workspace-form alert-preferences-form"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void mutate({
                  timezone: f.get("timezone"),
                  categories: f.getAll("category"),
                  inApp: f.get("inApp") === "on",
                  telegram: f.get("telegram") === "on",
                  email: f.get("email") === "on",
                  frequency: f.get("frequency"),
                  minimumReputation: Number(f.get("minimumReputation")),
                  minimumDivergence: Number(f.get("minimumDivergence")),
                  quietStart: f.get("quietStart"),
                  quietEnd: f.get("quietEnd"),
                });
              }}
            >
              <div className="form-section-heading">
                <span className="personal-card-icon">
                  <SlidersHorizontal size={20} />
                </span>
                <div>
                  <h2>Make your intelligence personal</h2>
                  <p>
                    Choose the signals that matter, then decide how and when
                    they reach you.
                  </p>
                </div>
              </div>
              <fieldset>
                <legend>01 / Signals to watch</legend>
                {[
                  "divergence",
                  "consensus-break",
                  "crowding",
                  "reversal",
                  "increase",
                  "thesis",
                  "outcome",
                  "reputation",
                  "security",
                ].map((kind) => (
                  <label key={kind}>
                    <input
                      type="checkbox"
                      name="category"
                      value={kind}
                      defaultChecked={
                        !Array.isArray(data.categories) ||
                        data.categories.includes(kind)
                      }
                    />
                    {
                      (
                        {
                          divergence: "Traders disagree",
                          "consensus-break": "Market opinion changes",
                          crowding: "Shared risk builds up",
                          reversal: "A trader changes direction",
                          increase: "A trader adds to a position",
                          thesis: "Trading views",
                          outcome: "A call’s result",
                          reputation: "Trader score changes",
                          security: "Account security",
                        } as Record<string, string>
                      )[kind]
                    }
                  </label>
                ))}
              </fieldset>
              <div className="form-section-heading">
                <div>
                  <h2>02 / Delivery & schedule</h2>
                  <p>Your preferred channels and quiet hours.</p>
                </div>
              </div>
              <fieldset className="delivery-channel-options">
                <legend>Delivery channels</legend>
                {["inApp", "telegram", "email"].map((channel) => (
                  <label key={channel}>
                    <input
                      name={channel}
                      type="checkbox"
                      defaultChecked={data[channel] === true}
                    />
                    {
                      (
                        {
                          inApp: "In-app notifications",
                          telegram: "Telegram",
                          email: "Email",
                        } as Record<string, string>
                      )[channel]
                    }
                  </label>
                ))}
              </fieldset>
              <label>
                Timezone
                <input
                  name="timezone"
                  defaultValue={String(data.timezone || "UTC")}
                  required
                />
              </label>
              <label>
                Frequency
                <select
                  name="frequency"
                  defaultValue={String(data.frequency || "immediate")}
                >
                  <option value="immediate">As updates happen</option>
                  <option value="daily">Once a day</option>
                  <option value="weekly">Once a week</option>
                </select>
              </label>
              <label>
                Minimum trader score
                <input
                  type="number"
                  name="minimumReputation"
                  min="0"
                  max="100"
                  defaultValue={Number(data.minimumReputation ?? 80)}
                />
              </label>
              <label>
                Minimum gap between trader views
                <input
                  type="number"
                  name="minimumDivergence"
                  min="0"
                  max="100"
                  defaultValue={Number(data.minimumDivergence ?? 20)}
                />
              </label>
              <label>
                Quiet hours start
                <input
                  name="quietStart"
                  type="time"
                  defaultValue={String(data.quietStart || "22:00")}
                />
              </label>
              <label>
                Quiet hours end
                <input
                  name="quietEnd"
                  type="time"
                  defaultValue={String(data.quietEnd || "07:00")}
                />
              </label>
              <div className="preference-edit-actions">
                <button disabled={pending} className="button primary">
                  {pending ? "Saving…" : "Save preferences"}
                </button>
                <button
                  type="button"
                  className="button"
                  disabled={pending}
                  onClick={() => setEditingAlerts(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </div>
  );
}
