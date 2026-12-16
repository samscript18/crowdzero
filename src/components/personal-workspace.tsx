"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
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
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<Row[]>([]),
    [message, setMessage] = useState("Loading…"),
    [data, setData] = useState<Record<string, unknown>>({}),
    [pending, setPending] = useState(false),
    [terms, setTerms] = useState(false);
  async function load() {
    try {
      const r = await fetch("/api/user/" + resource);
      if (r.status === 401) {
        setMessage("Sign in to use your private workspace.");
        return;
      }
      if (r.status === 409) {
        setTerms(true);
        setMessage(
          "Accept the current documents to activate personal features.",
        );
        return;
      }
      if (!r.ok) throw Error();
      const result = await r.json();
      setData(resource === "preferences" ? result.rows?.[0] || {} : result);
      setRows(result.rows || []);
      setMessage(
        result.rows?.length
          ? ""
          : "No saved items yet. Explore the analytics and add the items you want to monitor.",
      );
    } catch {
      setMessage("This account feature is currently unavailable.");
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
      }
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
  async function accountAction(action: string, body: unknown = {}) {
    setPending(true);
    try {
      const r = await fetch("/api/account/" + action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await r.json();
      if (!r.ok) throw Error(result.error || "Action failed");
      if (result.url) window.location.assign(result.url);
      else if (action === "delete") window.location.assign("/");
      else setMessage("Account action completed.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Account action failed.",
      );
    } finally {
      setPending(false);
    }
  }
  async function signout() {
    await fetch("/api/auth/sign-out", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    window.location.assign("/login");
  }
  return (
    <main id="main" className="public-article">
      <nav className="public-actions" aria-label="Personal workspace">
        {[
          "account",
          "following",
          "watchlist",
          "my-exposure",
          "saved",
          "notifications",
          "alerts",
        ].map((p) => (
          <Link key={p} href={"/dashboard/" + p}>
            {p.replaceAll("-", " ")}
          </Link>
        ))}
        <Link href="/dashboard">Analytics</Link>
      </nav>
      <h1>{page.replaceAll("-", " ")}</h1>
      <p role="status">{message}</p>
      {page === "notifications" && (
        <p>Unread notifications: {String(data.unread ?? 0)}</p>
      )}
      {terms ? (
        <form
          className="account-form"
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
          <button disabled={pending} className="public-button">
            Activate personal features
          </button>
        </form>
      ) : (
        <>
          {page === "account" && (
            <>
              <p>
                {String(data.name || "")} {String(data.email || "")}
              </p>
              <div className="public-actions">
                <Link href="/login">Sign in</Link>
                <button className="public-button" onClick={signout}>
                  Sign out
                </button>
                <a href="/api/account/export">Export my data</a>
                <button
                  disabled={pending}
                  onClick={() => void accountAction("revoke-sessions")}
                >
                  Revoke other sessions
                </button>
                <button
                  disabled={pending}
                  onClick={() => void accountAction("telegram-link")}
                >
                  Connect Telegram
                </button>
                <button
                  disabled={pending}
                  onClick={() => void accountAction("telegram-disconnect")}
                >
                  Disconnect Telegram
                </button>
              </div>
              <AccountSettings profile={data} />
            </>
          )}
          {page === "watchlist" && (
            <form className="account-form" onSubmit={createWatchlist}>
              <label>
                Watchlist name
                <input name="name" maxLength={80} required />
              </label>
              <button disabled={pending} className="public-button">
                Create watchlist
              </button>
            </form>
          )}
          {["following", "saved", "notifications"].includes(page) && (
            <label>
              Search items
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
          )}
          {(page === "alerts" ? [] : rows)
            .filter((row) =>
              [row.name, row.title, row.id]
                .join(" ")
                .toLowerCase()
                .includes(search.toLowerCase()),
            )
            .map((row) => (
              <article key={row.id} className="personal-row">
                <h2>{row.name || row.title || row.id}</h2>
                {row.summary && <p>{row.summary}</p>}
                {page === "notifications" &&
                  row.href?.startsWith("/dashboard/") && (
                    <Link href={row.href}>Inspect evidence →</Link>
                  )}
                {page === "following" && (
                  <p>
                    Reputation: {row.score ?? "Unavailable"} · Qualifying calls:{" "}
                    {row.calls ?? "Unavailable"} · Integrity:{" "}
                    {row.integrity ?? "Unavailable"}
                  </p>
                )}
                {page === "following" && (
                  <Link href={"/dashboard/traders/" + row.id}>
                    View trader evidence →
                  </Link>
                )}
                {page === "saved" && (
                  <Link
                    href={"/dashboard/reports/" + encodeURIComponent(row.id)}
                  >
                    Open report →
                  </Link>
                )}
                {page === "watchlist" && (
                  <form
                    className="account-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      const id = String(f.get("entry") || "").trim();
                      void mutate({
                        id: row.id,
                        name: f.get("name"),
                        entries: [
                          ...(row.entries || []),
                          ...(id ? [{ type: String(f.get("type")), id }] : []),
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
                    <button disabled={pending}>Save watchlist</button>
                  </form>
                )}
                {row.entries?.map((e) => (
                  <p key={e.type + e.id}>
                    {e.type}: {e.id}
                    {page === "watchlist" && (
                      <button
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
              </article>
            ))}
          {data.next && (
            <button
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
                  <article key={String(theme.theme)}>
                    <h2>{String(theme.theme)}</h2>
                    <p>
                      {String(theme.positions)} positions ·{" "}
                      {String(theme.longs)} long · {String(theme.shorts)} short
                      · {String(theme.traders)} traders ·{" "}
                      {String(theme.verified)} Verified traders
                    </p>
                  </article>
                ))}
            </>
          )}
          {page === "alerts" && (
            <form
              key={JSON.stringify(data)}
              className="account-form"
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
              <button disabled={pending} className="public-button">
                Save preferences
              </button>
            </form>
          )}
        </>
      )}
    </main>
  );
}
