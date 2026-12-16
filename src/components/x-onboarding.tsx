"use client";
import { useState, type FormEvent } from "react";
export function XOnboarding() {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    try {
      const email = new FormData(e.currentTarget).get("email");
      const response = await fetch("/api/auth/x-onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      setMessage((await response.json()).message);
    } catch {
      setMessage("Unable to continue. Please restart X sign-in.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="account-form" onSubmit={submit}>
      <p>
        X did not provide a confirmed email. Verify an address to finish
        creating your account. Your account will continue to use X sign-in only.
      </p>
      <label>
        Email address
        <input
          type="email"
          name="email"
          required
          maxLength={254}
          autoComplete="email"
        />
      </label>
      <button className="public-button" disabled={busy}>
        {busy ? "Sending…" : "Send verification email"}
      </button>
      <p role="status">{message}</p>
      <p>
        Open the verification email in this browser within ten minutes, then
        sign in with X again. Personal features remain unavailable until
        verification and terms acceptance are complete.
      </p>
    </form>
  );
}
