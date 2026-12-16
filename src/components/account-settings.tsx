"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { safeUrl } from "@/lib/public-utils";
import { useWorkspace } from "./workspace-shell";
import { Panel } from "./workspace-components";
type Session = {
  id: string;
  createdAt: string;
  expiresAt: string;
  current: boolean;
};
export function AccountSettings({
  profile,
}: {
  profile: Record<string, unknown>;
}) {
  const { refreshIdentity } = useWorkspace();
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [sessions, setSessions] = useState<Session[] | null>(null),
    [sessionError, setSessionError] = useState(false);
  async function loadSessions() {
    try {
      const r = await fetch("/api/account/sessions");
      if (!r.ok) throw Error();
      setSessions(await r.json());
      setSessionError(false);
    } catch {
      setSessionError(true);
      setSessions(null);
    }
  }
  useEffect(() => {
    void loadSessions();
  }, []);
  async function post(path: string, body: unknown) {
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await r.json();
      if (!r.ok) {
        setMessage(
          typeof result.error === "string"
            ? result.error
            : "Unable to update your account.",
        );
        return false;
      }
      if (result.url) window.location.assign(result.url);
      if (path === "/api/user/profile") await refreshIdentity();
      if (path === "/api/account/revoke-sessions") await loadSessions();
      setMessage("Account updated.");
      return true;
    } catch {
      setMessage(
        "The account request could not be completed. Retry when the connection is available.",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="account-settings">
      {message && (
        <p className="status-strip" role="status">
          {message}
        </p>
      )}
      <Panel
        title="Profile"
        subtitle="Your account identity and original authentication method"
      >
        <div className="workspace-panel-body">
          <div className="profile-identity">
            {typeof profile.image === "string" && safeUrl(profile.image) && (
              <img
                className="profile-avatar"
                src={safeUrl(profile.image)!}
                width={64}
                height={64}
                alt="Your profile avatar"
              />
            )}
            <div>
              <strong>{String(profile.name || "")}</strong>
              <p className="muted">{String(profile.email || "")}</p>
            </div>
          </div>
          <div className="workspace-metadata">
            <p>
              Authentication method{" "}
              <strong>{String(profile.provider || "Unavailable")}</strong>
            </p>
            <p>
              Created{" "}
              <strong>
                {profile.createdAt
                  ? new Date(String(profile.createdAt)).toLocaleDateString()
                  : "Unavailable"}
              </strong>
            </p>
          </div>
          <form
            className="workspace-form"
            onSubmit={(e) => {
              e.preventDefault();
              void post("/api/user/profile", {
                name: new FormData(e.currentTarget).get("name"),
              });
            }}
          >
            <label>
              Display name
              <input
                className="input"
                name="name"
                maxLength={100}
                required
                defaultValue={String(profile.name || "")}
              />
            </label>
            <button className="button primary" disabled={busy}>
              Save profile
            </button>
          </form>
        </div>
      </Panel>
      <Panel title="Security" subtitle="Sessions and account protection">
        <div className="workspace-panel-body">
          {profile.provider === "credential" ? (
            <form
              className="workspace-form"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void post("/api/auth/change-password", {
                  currentPassword: f.get("current"),
                  newPassword: f.get("next"),
                  revokeOtherSessions: true,
                });
              }}
            >
              <label>
                Current password
                <input
                  className="input"
                  name="current"
                  type="password"
                  required
                  autoComplete="current-password"
                />
              </label>
              <label>
                New password
                <input
                  className="input"
                  name="next"
                  type="password"
                  minLength={12}
                  maxLength={128}
                  required
                  autoComplete="new-password"
                />
              </label>
              <button className="button" disabled={busy}>
                Change password
              </button>
            </form>
          ) : (
            <p className="help">
              This account continues to use its original OAuth provider.
              Password creation and provider linking are unavailable.
            </p>
          )}
          <h3>Active sessions</h3>
          {sessionError ? (
            <p role="alert">
              Session records are unavailable.{" "}
              <button
                className="button small"
                onClick={() => void loadSessions()}
              >
                Retry sessions
              </button>
            </p>
          ) : sessions === null ? (
            <p role="status">Loading sessions…</p>
          ) : sessions.length ? (
            sessions.map((s) => (
              <div className="reading" key={s.id}>
                <strong>{s.current ? "This session" : "Other session"}</strong>
                <span className="small muted">
                  Created {new Date(s.createdAt).toLocaleString()} · Expires{" "}
                  {new Date(s.expiresAt).toLocaleString()}
                </span>
              </div>
            ))
          ) : (
            <p>No active session records were returned.</p>
          )}
          <button
            className="button"
            disabled={busy || sessions === null}
            onClick={() => void post("/api/account/revoke-sessions", {})}
          >
            Revoke other sessions
          </button>
        </div>
      </Panel>
      <Panel
        title="Connected services"
        subtitle="Personal delivery is separate from public publishing"
      >
        <div className="workspace-panel-body">
          <p className="help">
            Connect Telegram with a short-lived, single-use verification link.
            Enable your chosen delivery channels in alert preferences.
          </p>
          <div className="workspace-actions">
            <button
              className="button"
              disabled={busy}
              onClick={() => void post("/api/account/telegram-link", {})}
            >
              Connect Telegram
            </button>
            <button
              className="button"
              disabled={busy}
              onClick={() => void post("/api/account/telegram-disconnect", {})}
            >
              Disconnect Telegram
            </button>
            <Link className="text-link" href="/dashboard/alerts">
              Alert preferences →
            </Link>
          </div>
        </div>
      </Panel>
      <Panel title="Privacy" subtitle="Your personal data and account controls">
        <div className="workspace-panel-body">
          <a className="button" href="/api/account/export">
            Export my data
          </a>
          <form
            className="workspace-form account-deletion"
            onSubmit={async (e) => {
              e.preventDefault();
              const confirm = new FormData(e.currentTarget).get("confirmation");
              if (
                window.confirm(
                  "Permanently delete your account and personal subscriptions?",
                ) &&
                (await post("/api/account/delete", { confirm }))
              )
                window.location.assign("/");
            }}
          >
            <label>
              Type DELETE MY ACCOUNT to confirm
              <input className="input" name="confirmation" required />
            </label>
            <p className="help">
              Deletion requires a sign-in within the last five minutes. Shared
              analytical records are retained.{" "}
              <Link
                className="text-link"
                href="/login?next=%2Fdashboard%2Fsettings"
              >
                Sign in again
              </Link>
            </p>
            <button className="button danger" disabled={busy}>
              Delete account permanently
            </button>
          </form>
        </div>
      </Panel>
    </div>
  );
}
