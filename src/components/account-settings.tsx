"use client";
import { telegramChannelUrl } from "@/lib/telegram-public";
import { SessionLoader } from "./session-loader";
import { useState, useEffect } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { safeUrl } from "@/lib/public-utils";
import { useWorkspace } from "./workspace-shell";
import {
  LoaderCircle,
  Monitor,
  Smartphone,
  Tablet,
  UserRound,
  ShieldCheck,
  Plug,
  LockKeyhole,
  LogOut,
} from "lucide-react";
import { Panel } from "./workspace-components";
type Session = {
  id: string;
  createdAt: string;
  expiresAt: string;
  current: boolean;
  device?: { name: string; type: string };
  location?: string | null;
  ipAddress?: string | null;
  updatedAt?: string;
};
export function AccountSettings({
  profile,
}: {
  profile: Record<string, unknown>;
}) {
  const { refreshIdentity } = useWorkspace();
  const tabs = ["profile", "security", "connections", "privacy"];
  const [activeTab, setActiveTab] = useState("profile");
  useEffect(() => {
    const readHash = () => {
      const tab = window.location.hash.replace("#account-", "");
      if (tabs.includes(tab)) setActiveTab(tab);
    };
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, []);
  function selectTab(tab: string) {
    setActiveTab(tab);
    window.history.replaceState(null, "", `#account-${tab}`);
  }

  const [termsAccepted, setTermsAccepted] = useState(
    profile.termsAccepted === true,
  );
  useEffect(() => {
    setTermsAccepted(profile.termsAccepted === true);
  }, [profile.termsAccepted]);
  const [telegramConnected, setTelegramConnected] = useState<boolean | null>(
    typeof profile.telegramConnected === "boolean"
      ? profile.telegramConnected
      : null,
  );
  useEffect(() => {
    setTelegramConnected(
      typeof profile.telegramConnected === "boolean"
        ? profile.telegramConnected
        : null,
    );
  }, [profile.telegramConnected]);
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [pendingAction, setPendingAction] = useState<string | null>(null),
    [sessions, setSessions] = useState<Session[] | null>(null),
    [sessionError, setSessionError] = useState(false);
  const [pendingSession, setPendingSession] = useState<string | null>(null);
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
    setPendingAction(path);
    const sessionId =
      path === "/api/account/revoke-session"
        ? (body as { id: string }).id
        : null;
    setPendingSession(sessionId);
    setMessage("");
    let redirecting = false;
    try {
      const r = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await r.json();
      if (!r.ok || result.status === false) {
        setMessage(
          typeof result.error === "string"
            ? result.error
            : "Unable to update your account.",
        );
        return false;
      }
      if (
        path === "/api/account/revoke-all-sessions" ||
        (sessionId &&
          sessions?.some((entry) => entry.id === sessionId && entry.current))
      ) {
        window.location.assign("/login");
        redirecting = true;
        return true;
      }
      if (path === "/api/account/revoke-session") await loadSessions();
      if (path === "/api/user/terms") {
        setTermsAccepted(true);
        await refreshIdentity();
      }
      if (path === "/api/account/telegram-disconnect")
        setTelegramConnected(false);
      if (result.url) {
        window.location.assign(result.url);
        redirecting = true;
        return true;
      }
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
      if (!redirecting) {
        setBusy(false);
        setPendingAction(null);
        setPendingSession(null);
      }
    }
  }
  return (
    <div className="account-settings">
      <nav
        className="account-section-nav"
        role="tablist"
        aria-label="Account sections"
        onKeyDown={(event) => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key))
            return;
          event.preventDefault();
          const index = tabs.indexOf(activeTab);
          const next =
            event.key === "Home"
              ? 0
              : event.key === "End"
                ? tabs.length - 1
                : (index +
                    (event.key === "ArrowRight" ? 1 : -1) +
                    tabs.length) %
                  tabs.length;
          selectTab(tabs[next]);
          document.getElementById(`tab-${tabs[next]}`)?.focus();
        }}
      >
        {[
          ["profile", "Profile", UserRound],
          ["security", "Security", ShieldCheck],
          ["connections", "Connections", Plug],
          ["privacy", "Privacy", LockKeyhole],
        ].map(([id, label, Icon]) => {
          const I = Icon as typeof UserRound;
          return (
            <button
              type="button"
              key={String(id)}
              id={`tab-${id}`}
              role="tab"
              aria-selected={activeTab === id}
              aria-controls={`account-${id}`}
              tabIndex={activeTab === id ? 0 : -1}
              onClick={() => selectTab(String(id))}
            >
              <I size={17} />
              {String(label)}
              {activeTab === id && (
                <motion.span
                  aria-hidden="true"
                  className="account-tab-indicator"
                  layoutId="account-tab-indicator"
                  transition={{ type: "spring", stiffness: 460, damping: 40 }}
                />
              )}
            </button>
          );
        })}
      </nav>
      {message && (
        <p className="status-strip" role="status">
          {message}
        </p>
      )}
      {profile.termsAccepted !== undefined && !termsAccepted && (
        <section className="status-strip" aria-labelledby="alert-terms-title">
          <h3 id="alert-terms-title">Personal alert delivery is paused</h3>
          <p>
            Review and accept the current{" "}
            <Link href="/terms">Terms of Service</Link> and{" "}
            <Link href="/privacy">Privacy Policy</Link> to receive email and
            Telegram alerts. Your follows and saved items remain available.
          </p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void post("/api/user/terms", { accept: true });
            }}
          >
            <label className="signup-consent">
              <input type="checkbox" required disabled={busy} /> I accept the
              current Terms of Service and acknowledge the Privacy Policy.
            </label>
            <button className="button" disabled={busy}>
              {pendingAction === "/api/user/terms"
                ? "Saving…"
                : "Save acceptance"}
            </button>
          </form>
        </section>
      )}
      <div
        id="account-profile"
        className="account-section"
        role="tabpanel"
        aria-labelledby="tab-profile"
        hidden={activeTab !== "profile"}
      >
        <Panel title="Profile" subtitle="Your name, email and sign-in method">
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
              {!(
                typeof profile.image === "string" && safeUrl(profile.image)
              ) && (
                <span className="profile-avatar profile-avatar-fallback">
                  <UserRound size={28} aria-hidden="true" />
                </span>
              )}
              <div>
                <strong>{String(profile.name || "Your profile")}</strong>
                <p className="muted">{String(profile.email || "")}</p>
              </div>
            </div>
            <div className="workspace-metadata">
              <p>
                Sign-in method{" "}
                <strong>
                  {(
                    {
                      credential: "Email and password",
                      google: "Google",
                      twitter: "X",
                    } as Record<string, string>
                  )[String(profile.provider)] ||
                    String(profile.provider || "Not available")}
                </strong>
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
      </div>
      <div
        id="account-security"
        className="account-section"
        role="tabpanel"
        aria-labelledby="tab-security"
        hidden={activeTab !== "security"}
      >
        <Panel
          title="Security"
          subtitle="Manage your password and signed-in devices"
        >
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
                You sign in through Google or X. Manage your password with that
                service. Changing sign-in services is not supported.
              </p>
            )}
            <div className="session-section-heading">
              <div>
                <h3>Signed-in devices</h3>
                <p className="help">
                  Manage every active session on your account.
                </p>
              </div>
              {sessions && (
                <span className="session-count">
                  {sessions.length} active{" "}
                  {sessions.length === 1 ? "session" : "sessions"}
                </span>
              )}
            </div>
            {sessionError ? (
              <p role="alert">
                We couldn’t load your signed-in devices.{" "}
                <button
                  className="button small"
                  onClick={() => void loadSessions()}
                >
                  Try again
                </button>
              </p>
            ) : sessions === null ? (
              <SessionLoader inline title="Loading signed-in devices" />
            ) : sessions.length ? (
              <div className="device-grid">
                {sessions.map((s) => {
                  const DeviceIcon =
                    s.device?.type === "phone"
                      ? Smartphone
                      : s.device?.type === "tablet"
                        ? Tablet
                        : Monitor;
                  return (
                    <article
                      className={`device-card ${s.current ? "device-current" : ""}`}
                      key={s.id}
                    >
                      <span className="device-icon">
                        <DeviceIcon size={24} aria-hidden="true" />
                      </span>
                      <div className="device-details">
                        <div className="device-title">
                          <h4>
                            {s.device?.name || "Device details unavailable"}
                          </h4>
                          {s.current && (
                            <span className="device-current-badge">
                              This device
                            </span>
                          )}
                        </div>
                        <dl className="session-metadata">
                          <div>
                            <dt>IP address</dt>
                            <dd>{s.ipAddress || "Unavailable"}</dd>
                          </div>
                          <div>
                            <dt>Signed in</dt>
                            <dd>
                              {new Date(s.createdAt).toLocaleString("en-GB", {
                                day: "numeric",
                                month: "short",
                                hour: "numeric",
                                minute: "2-digit",
                                hour12: true,
                              })}
                            </dd>
                          </div>
                          <div>
                            <dt>Expires</dt>
                            <dd>
                              {new Date(s.expiresAt).toLocaleString("en-GB", {
                                day: "numeric",
                                month: "short",
                                hour: "numeric",
                                minute: "2-digit",
                                hour12: true,
                              })}
                            </dd>
                          </div>
                        </dl>
                        <button
                          className="button small session-signout"
                          disabled={busy}
                          aria-label={`Sign out ${s.device?.name || "device"}${s.current ? " (this device)" : ""}`}
                          aria-busy={pendingSession === s.id}
                          onClick={() =>
                            void post("/api/account/revoke-session", {
                              id: s.id,
                            })
                          }
                        >
                          {pendingSession === s.id ? (
                            <LoaderCircle
                              size={14}
                              className="busy-spinner"
                              aria-hidden="true"
                            />
                          ) : (
                            <LogOut size={14} aria-hidden="true" />
                          )}
                          {pendingSession === s.id
                            ? "Signing out…"
                            : "Sign out"}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <p>No active session records were returned.</p>
            )}
            <div className="session-bulk-actions">
              <button
                className="button"
                disabled={busy || !sessions?.some((entry) => !entry.current)}
                onClick={() => void post("/api/account/revoke-sessions", {})}
              >
                {pendingAction === "/api/account/revoke-sessions"
                  ? "Signing out…"
                  : "Sign out other devices"}
              </button>
              <button
                className="button"
                disabled={busy || !sessions?.length}
                onClick={() =>
                  void post("/api/account/revoke-all-sessions", {})
                }
              >
                {pendingAction === "/api/account/revoke-all-sessions"
                  ? "Signing out…"
                  : "Sign out all devices"}
              </button>
              <p className="help">
                Signing out all devices includes this session.
              </p>
            </div>
          </div>
        </Panel>
      </div>
      <div
        id="account-connections"
        className="account-section"
        role="tabpanel"
        aria-labelledby="tab-connections"
        hidden={activeTab !== "connections"}
      >
        <Panel
          title="Connected services"
          subtitle="Connect services for your personal updates"
        >
          <div className="workspace-panel-body telegram-connection">
            <div className="telegram-connection-heading">
              <h3>Telegram</h3>
              <span className="telegram-connection-status" role="status">
                {telegramConnected === null
                  ? "Status unavailable"
                  : telegramConnected
                    ? "Connected"
                    : "Not connected"}
              </span>
            </div>
            <p className="help">
              {telegramConnected
                ? "Telegram is linked to your account. Choose which updates to receive in alert preferences."
                : "Link your Telegram account to receive personal updates. You’ll finish connecting in Telegram."}
            </p>
            <div className="telegram-connection-actions">
              {telegramConnected === true ? (
                <button
                  className="button"
                  disabled={busy}
                  onClick={() =>
                    void post("/api/account/telegram-disconnect", {})
                  }
                >
                  Disconnect Telegram
                </button>
              ) : (
                <button
                  className="button primary"
                  disabled={busy || telegramConnected === null}
                  aria-busy={pendingAction === "/api/account/telegram-link"}
                  onClick={() => void post("/api/account/telegram-link", {})}
                >
                  {pendingAction === "/api/account/telegram-link" && (
                    <LoaderCircle
                      size={16}
                      className="busy-spinner"
                      aria-hidden="true"
                    />
                  )}
                  {pendingAction === "/api/account/telegram-link"
                    ? "Connecting…"
                    : "Connect Telegram"}
                </button>
              )}
              <Link className="text-link" href="/dashboard/alerts">
                Alert preferences
              </Link>
            </div>
            <div className="telegram-broadcast-invite">
              <h3>Shared broadcast feed</h3>
              <p className="help">
                Follow platform market alerts in our Telegram channel. Everyone
                sees the same updates; joining is separate from your personal
                bot connection.
              </p>
              <a
                className="text-link"
                href={telegramChannelUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Join the Telegram channel
              </a>
            </div>
            <p className="help">
              In the bot, send /help for examples, /score followed by a trader
              username or ID, or /consensus followed by an asset such as BTC.
            </p>
          </div>
        </Panel>
      </div>
      <div
        id="account-privacy"
        className="account-section"
        role="tabpanel"
        aria-labelledby="tab-privacy"
        hidden={activeTab !== "privacy"}
      >
        <Panel
          title="Privacy"
          subtitle="Download your data or delete your account"
        >
          <div className="workspace-panel-body">
            <a className="button" href="/api/account/export">
              Export my data
            </a>
            <form
              className="workspace-form account-deletion"
              onSubmit={async (e) => {
                e.preventDefault();
                const confirm = new FormData(e.currentTarget).get(
                  "confirmation",
                );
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
    </div>
  );
}
