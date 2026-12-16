"use client";
import { useEffect, useState } from "react";
import { LoaderCircle, ArrowUpRight } from "lucide-react";
type Status = {
  configured: boolean;
  connected: boolean;
  expectedUsername: string | null;
  username: string | null;
  callbackUrl: string;
  missing: string[];
  reconnectRequired: boolean;
};
export function XPublishingConnection() {
  const [status, setStatus] = useState<Status | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/administration/x-publishing", {
          signal: controller.signal,
        });
        if (!response.ok) throw Error();
        setStatus(await response.json());
        const outcome = new URLSearchParams(window.location.search).get("x");
        if (outcome === "connected")
          setMessage(
            "The platform X account is connected for automatic publishing.",
          );
        if (outcome === "wrong-account")
          setMessage(
            "That X account does not match the configured platform username. Reconnect while signed in to the CROWDZERO X account.",
          );
        if (outcome === "failed")
          setMessage(
            "X authorization was canceled, expired or could not be verified. Please try again.",
          );
      } catch {
        if (!controller.signal.aborted)
          setMessage(
            "Unable to load the X publishing connection. Refresh to retry.",
          );
      }
    }
    void load();
    return () => controller.abort();
  }, []);
  async function connect() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/administration/x-publishing", {
        method: "POST",
      });
      const payload = await response.json();
      if (!response.ok || typeof payload.url !== "string")
        throw Error(payload.error || "Unable to start X authorization.");
      window.location.assign(payload.url);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to connect X.",
      );
      setBusy(false);
    }
  }
  return (
    <section
      className="admin-record x-publishing-connection"
      aria-labelledby="x-connection-title"
    >
      <div>
        <span className="eyebrow">PLATFORM X ACCOUNT</span>
        <h2 id="x-connection-title">Connect CROWDZERO to X</h2>
      </div>
      <p>
        Authorize{" "}
        {status?.expectedUsername
          ? `@${status.expectedUsername}`
          : "the platform account"}{" "}
        to publish CROWDZERO’s market alerts automatically. This connection is
        separate from signing in with X.
      </p>
      {status && (
        <p className="help">
          {status.connected
            ? `Connected as @${status.username}`
            : status.reconnectRequired
              ? "Reconnect required"
              : "Not connected"}
        </p>
      )}
      {status && !status.configured && (
        <div className="x-publishing-setup">
          <p>
            Add these dedicated publishing settings to the server configuration:
          </p>
          <ul>
            {status.missing.map((key) => (
              <li key={key}>
                <code>{key}</code>
              </li>
            ))}
          </ul>
          <p>
            In the X Developer Console, add this exact OAuth 2.0 callback URL:
          </p>
          <code className="x-callback-url">{status.callbackUrl}</code>
        </div>
      )}
      {status?.configured && !status.connected && (
        <div className="x-publishing-setup">
          <p>
            Register this exact callback URL in your X app’s OAuth 2.0 settings:
          </p>
          <code className="x-callback-url">{status.callbackUrl}</code>
        </div>
      )}
      <button
        className="button primary"
        disabled={!status?.configured || busy}
        aria-busy={busy}
        onClick={() => void connect()}
      >
        {busy ? (
          <LoaderCircle className="busy-spinner" size={16} aria-hidden="true" />
        ) : (
          <ArrowUpRight size={16} aria-hidden="true" />
        )}
        {busy
          ? "Opening X authorization…"
          : status?.connected
            ? "Reconnect CROWDZERO X account"
            : "Connect CROWDZERO X account"}
      </button>
      <p className="help">
        Sign in to the CROWDZERO X account on the authorization screen. A
        different account will be rejected.
      </p>
      {message && (
        <p role="status" className="status-strip">
          {message}
        </p>
      )}
    </section>
  );
}
