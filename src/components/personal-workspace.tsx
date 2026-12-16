"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useWorkspace } from "./workspace-shell";
import { Panel, Empty } from "./workspace-components";
import {
  workspaceTitles,
  personalDescriptions,
} from "@/lib/workspace-navigation";
import { safeAccountRedirect } from "@/lib/auth-policy";
import { AccountSettings } from "./account-settings";
type Row = {
  id: string;
  name?: string;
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
  const { search, refreshNotifications, refreshIdentity } = useWorkspace();
  const router = useRouter(),
    pathname = usePathname(),
    query = useSearchParams();
  const [phase, setPhase] = useState<
    "loading" | "ready" | "error" | "restricted" | "terms"
  >("loading");
  const [rows, setRows] = useState<Row[]>([]),
    [message, setMessage] = useState("Loading…"),
    [data, setData] = useState<Record<string, unknown>>({}),
    [pending, setPending] = useState(false),
    [terms, setTerms] = useState(false);
  async function load() {
    try {
      const r = await fetch("/api/user/" + resource);
      if (r.status === 401) {
        router.replace(
          "/login?next=" +
            encodeURIComponent(
              pathname + (query.size ? "?" + query.toString() : ""),
            ),
        );
        return;
      }
      if (r.status === 409) {
        setPhase("terms");
        setTerms(true);
        setMessage(
          "Accept the current documents to activate personal features.",
        );
        return;
      }
      if (r.status === 403) {
        setPhase("restricted");
        setRows([]);
        setData({});
        setMessage(
          "Analytical access is restricted by the current Centaur permission scope. Your private references remain saved.",
        );
        return;
      }
      if (!r.ok) throw Error();
      const result = await r.json();
      setPhase("ready");
      if (resource === "profile") setTerms(result.termsAccepted === false);
      setData(resource === "preferences" ? result.rows?.[0] || {} : result);
      setRows(result.rows || []);
      setMessage(
        ["following", "watchlist", "saved", "notifications"].includes(page) &&
          !result.rows?.length
          ? "No saved items yet. Explore the analytics and add what you want to monitor."
          : "",
      );
    } catch {
      setPhase("error");
      setRows([]);
      setData({});
      setMessage(
        "Account data is temporarily unavailable. No unavailable measurements are shown as zero.",
      );
    }
  }
  useEffect(() => {
    void load();
    const timer =
      page === "notifications"
        ? setInterval(() => void load(), 60000)
        : undefined;
    return () => clearInterval(timer);
  }, [page]);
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
      if (target === "terms") {
        setTerms(false);
        await refreshIdentity();
        const next = query.get("next");
        if (next) {
          router.replace(safeAccountRedirect(next));
          router.refresh();
          return;
        }
      }
      if (resource === "notifications") await refreshNotifications();
      await load();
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
    <div className="personal-workspace">
      <div className="page-head">
        <div>
          <span className="eyebrow">PERSONAL WORKSPACE</span>
          <h1>{workspaceTitles[page]}</h1>
          <p className="subtitle">{personalDescriptions[page]}</p>
        </div>
        <button className="button" onClick={() => void load()}>
          Refresh
        </button>
      </div>
      {message && (
        <p
          className={`status-strip ${phase === "error" ? "error" : phase === "restricted" ? "warn" : ""}`}
          role={phase === "error" ? "alert" : "status"}
        >
          {message}
        </p>
      )}
      {page === "notifications" && phase === "ready" && (
        <p className="help">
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
            title="This request could not be completed"
            text={message}
            action={
              <button className="button" onClick={() => void load()}>
                Retry
              </button>
            }
          />
        </Panel>
      ) : terms ? (
        <form
          className="workspace-form"
          onSubmit={(e) => {
            e.preventDefault();
            void mutate({ accept: true }, "POST", "terms");
          }}
        >
          <label>
            <input type="checkbox" required />I accept the{" "}
            <Link href="/terms-of-service">Terms</Link> and acknowledge the{" "}
            <Link href="/privacy-policy">Privacy Policy</Link> (16 December
            2026).
          </label>
          <button disabled={pending} className="button primary">
            Activate personal features
          </button>
        </form>
      ) : (
        <>
          {page === "account" && <AccountSettings profile={data} />}
          {page === "watchlist" && (
            <form className="workspace-form" onSubmit={createWatchlist}>
              <label>
                Watchlist name
                <input name="name" maxLength={80} required />
              </label>
              <button disabled={pending} className="button primary">
                Create watchlist
              </button>
            </form>
          )}

          {(page === "alerts" ? [] : rows)
            .filter((row) =>
              [row.name, row.title, row.id]
                .join(" ")
                .toLowerCase()
                .includes(search.toLowerCase()),
            )
            .map((row) => (
              <Panel
                key={row.id}
                title={row.name || row.title || row.id}
                className="personal-row"
              >
                <div className="workspace-panel-body">
                  {row.summary && <p>{row.summary}</p>}
                  {page === "notifications" &&
                    row.href?.startsWith("/dashboard/") && (
                      <Link className="text-link" href={row.href}>
                        Inspect evidence →
                      </Link>
                    )}
                  {page === "following" && (
                    <p>
                      Reputation: {row.score ?? "Unavailable"} · Qualifying
                      calls: {row.calls ?? "Unavailable"} · Integrity:{" "}
                      {row.integrity ?? "Unavailable"}
                    </p>
                  )}
                  {page === "following" && (
                    <Link
                      className="text-link"
                      href={"/dashboard/traders/" + encodeURIComponent(row.id)}
                    >
                      View trader evidence →
                    </Link>
                  )}
                  {page === "saved" && (
                    <Link
                      className="text-link"
                      href={"/dashboard/reports/" + encodeURIComponent(row.id)}
                    >
                      Open report →
                    </Link>
                  )}
                  {page === "watchlist" && (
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
                        Asset or trader ID, or exact theme name
                        <input name="entry" maxLength={120} />
                      </label>
                      <p>
                        Trader and asset identifiers appear in their workspace
                        page URLs. Theme names must match an existing exposure
                        classification.
                      </p>
                      <button className="button" disabled={pending}>
                        Save watchlist
                      </button>
                    </form>
                  )}
                  {row.entries?.map((e) => (
                    <p key={e.type + e.id}>
                      {e.type}: {e.id}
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
                                  entry.type !== e.type || entry.id !== e.id,
                              ),
                            })
                          }
                        >
                          Remove entry
                        </button>
                      )}
                    </p>
                  ))}
                  <button
                    className="button small"
                    disabled={pending}
                    onClick={() =>
                      void mutate(
                        { id: row.id },
                        page === "notifications" ? "POST" : "DELETE",
                      )
                    }
                  >
                    {page === "notifications" ? "Mark read" : "Remove"}
                  </button>
                </div>
              </Panel>
            ))}
          {!!data.next && (
            <button
              className="button"
              disabled={pending}
              onClick={async () => {
                setPending(true);
                try {
                  const r = await fetch(
                    "/api/user/" +
                      resource +
                      "?cursor=" +
                      encodeURIComponent(String(data.next)),
                  );
                  if (!r.ok) throw Error();
                  const next = await r.json();
                  setRows([...rows, ...next.rows]);
                  setData({ ...data, next: next.next });
                } catch {
                  setMessage("Unable to load more items.");
                } finally {
                  setPending(false);
                }
              }}
            >
              Load more
            </button>
          )}
          {page === "notifications" && rows.length > 0 && (
            <button
              className="button"
              disabled={pending}
              onClick={() => void mutate({ all: true })}
            >
              Mark all read
            </button>
          )}
          {page === "my-exposure" && (
            <>
              <p>Followed traders: {String(data.followedTraders ?? "—")}</p>
              <p>
                Exposure uses counts of positions, not capital weights or your
                actual holdings.
              </p>
              {Array.isArray(data.themes) &&
                data.themes.map((theme: Record<string, unknown>) => (
                  <Panel key={String(theme.theme)} title={String(theme.theme)}>
                    <div className="workspace-panel-body">
                      <p>
                        {String(theme.positions)} positions ·{" "}
                        {String(theme.longs)} long · {String(theme.shorts)}{" "}
                        short · {String(theme.traders)} traders ·{" "}
                        {String(theme.verified)} Verified traders
                      </p>
                    </div>
                  </Panel>
                ))}
            </>
          )}
          {page === "alerts" && (
            <form
              key={JSON.stringify(data)}
              className="workspace-form"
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
              <fieldset>
                <legend>Alert categories</legend>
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
                    {kind}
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
              {["inApp", "telegram", "email"].map((channel) => (
                <label key={channel}>
                  <input
                    name={channel}
                    type="checkbox"
                    defaultChecked={data[channel] === true}
                  />
                  {channel}
                </label>
              ))}
              <label>
                Frequency
                <select
                  name="frequency"
                  defaultValue={String(data.frequency || "immediate")}
                >
                  <option>immediate</option>
                  <option>daily</option>
                  <option>weekly</option>
                </select>
              </label>
              <label>
                Minimum reputation
                <input
                  type="number"
                  name="minimumReputation"
                  min="0"
                  max="100"
                  defaultValue={Number(data.minimumReputation ?? 80)}
                />
              </label>
              <label>
                Minimum divergence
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
              <button disabled={pending} className="button primary">
                Save preferences
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
}
