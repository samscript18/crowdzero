"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
export function AdminWorkspace({ section }: { section: string }) {
  const [result, setResult] = useState<Record<string, unknown>>({}),
    [message, setMessage] = useState("Loading…"),
    [search, setSearch] = useState("");
  async function load() {
    const r = await fetch(
      "/api/administration/" +
        section +
        "?search=" +
        encodeURIComponent(search),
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
            <pre style={{ whiteSpace: "pre-wrap" }}>
              {JSON.stringify(row, null, 2)}
            </pre>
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
    </main>
  );
}
