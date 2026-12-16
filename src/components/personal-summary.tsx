"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
export function PersonalSummary() {
  const [data, setData] = useState<{
    follows: unknown[];
    watchlists: unknown[];
    saved: unknown[];
    notifications: unknown[];
    findings: { id: string; title: string }[];
  } | null>(null);
  useEffect(() => {
    fetch("/api/user/summary")
      .then((r) => (r.ok ? r.json() : null))
      .then(setData)
      .catch(() => {});
  }, []);
  return (
    <section className="panel" style={{ padding: 24, marginBottom: 24 }}>
      <h2>Your intelligence workspace</h2>
      {data ? (
        <>
          <p>
            {data.follows.length} followed traders · {data.watchlists.length}{" "}
            watchlists · {data.saved.length} saved reports
          </p>
          {data.findings.length ? (
            data.findings.map((f) => (
              <p key={f.id}>
                <Link href={"/dashboard/reports/" + encodeURIComponent(f.id)}>
                  {f.title}
                </Link>
              </p>
            ))
          ) : (
            <p>No current findings match your follows or watchlists.</p>
          )}
          <Link className="text-link" href="/dashboard/my-exposure">
            Inspect personal exposure →
          </Link>
        </>
      ) : (
        <p>
          <Link href="/login">Sign in</Link> to follow traders, save reports and
          monitor personal exposure. New accounts complete terms acceptance in{" "}
          <Link href="/dashboard/account">account settings</Link>.
        </p>
      )}
      <nav className="public-actions" aria-label="Personal intelligence">
        <Link href="/dashboard/following">Following</Link>
        <Link href="/dashboard/watchlist">Watchlists</Link>
        <Link href="/dashboard/saved">Saved reports</Link>
        <Link href="/dashboard/notifications">Notifications</Link>
        <Link href="/dashboard/account">Account</Link>
      </nav>
    </section>
  );
}
