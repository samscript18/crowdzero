"use client";
import { useState, useEffect } from "react";
import { safeUrl } from "@/lib/public-utils";
export function AccountSettings({
  profile,
}: {
  profile: Record<string, unknown>;
}) {
  const [message, setMessage] = useState(""),
    [sessions, setSessions] = useState<
      { id: string; createdAt: string; expiresAt: string; current: boolean }[]
    >([]);
  useEffect(() => {
    fetch("/api/account/sessions")
      .then((r) => (r.ok ? r.json() : []))
      .then(setSessions)
      .catch(() => {});
  }, []);
  async function post(path: string, body: unknown) {
    const r = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setMessage(
      r.ok
        ? "Account updated."
        : "Unable to update account. Check your details; deletion requires a sign-in within five minutes.",
    );
    return r.ok;
  }
  return (
    <section>
      {typeof profile.image === "string" && safeUrl(profile.image) && (
        <img
          src={safeUrl(profile.image)!}
          width={64}
          height={64}
          alt="Your profile avatar"
        />
      )}
      <p>Authentication method: {String(profile.provider || "unavailable")}</p>
      <p>Created: {String(profile.createdAt || "unavailable")}</p>
      <form
        className="account-form"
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
            name="name"
            maxLength={100}
            required
            defaultValue={String(profile.name || "")}
          />
        </label>
        <button className="public-button">Save profile</button>
      </form>
      {profile.provider === "credential" && (
        <form
          className="account-form"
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
              name="current"
              type="password"
              required
              autoComplete="current-password"
            />
          </label>
          <label>
            New password
            <input
              name="next"
              type="password"
              required
              minLength={12}
              maxLength={128}
              autoComplete="new-password"
            />
          </label>
          <button className="public-button">Change password</button>
        </form>
      )}
      <h2>Active sessions</h2>
      {sessions.map((s) => (
        <p key={s.id}>
          {s.current ? "This session" : "Other session"} · Created{" "}
          {new Date(s.createdAt).toLocaleString()} · Expires{" "}
          {new Date(s.expiresAt).toLocaleString()}
        </p>
      ))}
      <form
        className="account-form"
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
          <input name="confirmation" required />
        </label>
        <p>
          Sign in again within five minutes before deletion. Shared market
          evidence is retained.
        </p>
        <button className="public-button">Delete account permanently</button>
      </form>
      <p role="status">{message}</p>
    </section>
  );
}
