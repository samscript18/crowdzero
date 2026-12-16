"use client";
import { useEffect, useState } from "react";
import { XPublishingConnection } from "./x-publishing-connection";
import { XTestPost } from "./x-test-post";
import { RefreshButton } from "./refresh-button";
import Link from "next/link";
function AdminFields({ value }: { value: Record<string, unknown> }) {
  return (
    <dl className="admin-fields">
      {Object.entries(value).map(([key, item]) => (
        <div key={key}>
          <dt>{key.replaceAll(/([A-Z])/g, " $1").replaceAll("_", " ")}</dt>
          <dd>
            {item === null || item === undefined ? (
              <span className="muted">Unavailable</span>
            ) : typeof item === "boolean" ? (
              <span className={`badge ${item ? "" : "neutral"}`}>
                {item ? "Yes" : "No"}
              </span>
            ) : typeof item === "object" ? (
              <details>
                <summary>
                  Inspect{" "}
                  {Array.isArray(item) ? `${item.length} records` : "details"}
                </summary>
                <pre className="admin-json">
                  {JSON.stringify(item, null, 2)}
                </pre>
              </details>
            ) : (
              String(item)
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
export function AdminWorkspace({ section }: { section: string }) {
  const [result, setResult] = useState<Record<string, unknown>>({}),
    [message, setMessage] = useState("Loading…"),
    [search, setSearch] = useState("");
  async function load(cursor?: string) {
    const r = await fetch(
      "/api/administration/" +
        section +
        "?search=" +
        encodeURIComponent(search) +
        (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""),
    );
    if (!r.ok) {
      setMessage("Administrator access is required.");
      return;
    }
    setResult(await r.json());
    setMessage("");
  }
  useEffect(() => {
    void load();
  }, [section]);
  async function action(userId: string, action: string) {
    if (!window.confirm(`Confirm ${action} for this account?`)) return;
    const r = await fetch("/api/administration/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, action }),
    });
    setMessage(r.ok ? "Action recorded." : "Action failed.");
    await load();
  }
  return (
    <div className={`admin-console admin-${section}`}>
      <header className="page-head">
        <div>
          <span className="eyebrow">ADMINISTRATION</span>
          <h1>
            {section === "overview"
              ? "Operations overview"
              : section.replaceAll("-", " ")}
          </h1>
          <p className="subtitle">
            Manage accounts, check data connections and review outgoing updates.
          </p>
        </div>
        <RefreshButton onRefresh={() => load()} />
      </header>
      <nav className="admin-navigation" aria-label="Administration">
        {[
          "overview",
          "users",
          "integrations",
          "health",
          "audit-logs",
          "sync",
          "alerts",
          "publications",
        ].map((s) => (
          <Link
            className={section === s ? "active" : ""}
            aria-current={section === s ? "page" : undefined}
            key={s}
            href={"/admin/" + (s === "overview" ? "" : s)}
          >
            {
              (
                {
                  overview: "Overview",
                  users: "Users",
                  integrations: "Connections",
                  health: "System health",
                  "audit-logs": "Activity log",
                  sync: "Data updates",
                  alerts: "Alerts",
                  publications: "Publishing",
                } as Record<string, string>
              )[s]
            }
          </Link>
        ))}
        <Link href="/dashboard">Workspace</Link>
      </nav>

      {message && (
        <p className="status-strip" role="status">
          {message}
        </p>
      )}
      {section === "publications" && <XPublishingConnection />}
      {section === "publications" && <XTestPost />}
      {section === "publications" && (
        <section
          className="admin-record"
          aria-labelledby="automatic-publishing-title"
        >
          <h2 id="automatic-publishing-title">Automatic platform publishing</h2>
          <p>
            CROWDZERO’s worker publishes eligible market alerts to the
            platform’s configured X account and Telegram channel. No per-alert
            approval is needed.
          </p>
          <p className="help">
            This page tracks delivery. Suppressed alerts and posts already sent,
            in flight or awaiting reconciliation are not resent.
          </p>
        </section>
      )}
      {section === "sync" && (
        <button
          className="button"
          onClick={async () => {
            if (!window.confirm("Start an authorized Centaur synchronization?"))
              return;
            const r = await fetch("/api/administration/sync", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ confirm: "SYNC" }),
            });
            setMessage(
              r.status === 202
                ? "Data update queued. Check Inngest for progress."
                : r.ok
                  ? "Synchronization completed."
                  : "Synchronization was rejected or failed.",
            );
            void load();
          }}
        >
          Run authorized sync
        </button>
      )}
      {section === "users" && (
        <form
          className="workspace-form"
          onSubmit={(e) => {
            e.preventDefault();
            void load();
          }}
        >
          <label>
            Search email
            <input value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <button className="button">Search</button>
        </form>
      )}
      {Array.isArray(result.rows) ? (
        result.rows.map((row: Record<string, unknown>, i) => (
          <article className="admin-record" key={String(row.id || i)}>
            {section === "users" ? (
              <>
                <h2>{String(row.name || row.email)}</h2>
                <p>
                  {String(row.email)} · {String(row.role || "USER")} ·{" "}
                  {row.suspended ? "Suspended" : "Active"}
                </p>
                <p>
                  Registered: {String(row.createdAt)} · Authentication:{" "}
                  {String(row.provider || "Unavailable")}
                </p>
              </>
            ) : (
              <AdminFields value={row} />
            )}
            {section === "publications" &&
              Array.isArray(row.deliveries) &&
              row.deliveries
                .filter((delivery) => delivery.destination === "x")
                .map((delivery) => (
                  <div className="notice" key="x-delivery">
                    <strong>
                      X delivery: {String(delivery.status).replaceAll("_", " ")}
                    </strong>
                    {delivery.reason && <p>{String(delivery.reason)}</p>}
                    {delivery.postId &&
                      /^\d+$/.test(String(delivery.postId)) && (
                        <a
                          className="text-link"
                          href={`https://x.com/i/status/${delivery.postId}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          View published post on X
                        </a>
                      )}
                  </div>
                ))}
            {["alerts", "publications"].includes(section) && (
              <div className="public-actions">
                {["retry"].map((operation) => (
                  <button
                    className="button"
                    key={operation}
                    onClick={async () => {
                      if (
                        !window.confirm(
                          "Confirm the provider did not deliver the failed publication. Sent, in-flight and unknown states cannot be retried.",
                        )
                      )
                        return;
                      const r = await fetch("/api/administration/alerts", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          alertId: row.id,
                          operation,
                          confirm: "APPROVE_PUBLICATION",
                          confirmProviderNotDelivered: operation === "retry",
                        }),
                      });
                      setMessage(
                        r.ok
                          ? "Publication control recorded. The configured worker handles delivery."
                          : "Operation rejected. Verify operator gates and delivery state.",
                      );
                      void load();
                    }}
                  >
                    Retry confirmed failed delivery
                  </button>
                ))}
              </div>
            )}
            {section === "alerts" && (
              <button
                className="button"
                onClick={async () => {
                  const r = await fetch("/api/administration/alerts", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      alertId: row.id,
                      suppressed: !row.suppressed,
                    }),
                  });
                  setMessage(
                    r.ok
                      ? "Alert control recorded."
                      : "Unable to update alert.",
                  );
                  void load();
                }}
              >
                {row.suppressed ? "Restore eligibility" : "Suppress delivery"}
              </button>
            )}
            {section === "users" && (
              <div className="public-actions">
                {["suspend", "restore", "revoke"].map((a) => (
                  <button
                    className="button"
                    key={a}
                    onClick={() => void action(String(row.id), a)}
                  >
                    {a}
                  </button>
                ))}
              </div>
            )}
          </article>
        ))
      ) : (
        <div className="admin-record">
          <AdminFields value={result} />
        </div>
      )}
      {typeof result.next === "string" && (
        <button
          className="button"
          onClick={() => void load(String(result.next))}
        >
          Next page
        </button>
      )}
    </div>
  );
}
