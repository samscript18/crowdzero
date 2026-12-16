"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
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
    <main className="public-article">
      <nav className="public-actions">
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
          <Link key={s} href={"/admin/" + (s === "overview" ? "" : s)}>
            {s}
          </Link>
        ))}
        <Link href="/dashboard">Workspace</Link>
      </nav>
      <h1>Administration / {section}</h1>
      <p role="status">{message}</p>
      {section === "sync" && (
        <button
          onClick={async () => {
            if (!window.confirm("Start an authorized Centaur synchronization?"))
              return;
            const r = await fetch("/api/administration/sync", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ confirm: "SYNC" }),
            });
            setMessage(
              r.ok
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
          onSubmit={(e) => {
            e.preventDefault();
            void load();
          }}
        >
          <label>
            Search email
            <input value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <button>Search</button>
        </form>
      )}
      {Array.isArray(result.rows) ? (
        result.rows.map((row: Record<string, unknown>, i) => (
          <article key={String(row.id || i)}>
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
              <pre style={{ whiteSpace: "pre-wrap" }}>
                {JSON.stringify(row, null, 2)}
              </pre>
            )}
            {["alerts", "publications"].includes(section) && (
              <div className="public-actions">
                {["approve", "retry"].map((operation) => (
                  <button
                    key={operation}
                    onClick={async () => {
                      if (
                        !window.confirm(
                          operation === "retry"
                            ? "Confirm the provider did not deliver the failed publication. Sent, in-flight and unknown states cannot be retried."
                            : "Approve this alert for the configured public publishing worker?",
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
                    {operation === "retry"
                      ? "Retry confirmed failed delivery"
                      : "Approve publication"}
                  </button>
                ))}
              </div>
            )}
            {section === "alerts" && (
              <button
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
        <pre style={{ whiteSpace: "pre-wrap" }}>
          {JSON.stringify(result, null, 2)}
        </pre>
      )}
      {typeof result.next === "string" && (
        <button onClick={() => void load(String(result.next))}>
          Next page
        </button>
      )}
    </main>
  );
}
