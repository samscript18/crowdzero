"use client";
import { useState, useEffect, type FormEvent } from "react";
import Link from "next/link";
import { safeAccountRedirect } from "@/lib/auth-policy";
export function AuthForm({
  mode,
  available,
}: {
  mode: string;
  available: { email: boolean; google: boolean; twitter: boolean };
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [visible, setVisible] = useState(false),
    [accepted, setAccepted] = useState(false);
  useEffect(() => {
    if (
      mode === "login" &&
      new URLSearchParams(window.location.search).get("onboarding") ===
        "verified"
    )
      setMessage("Email verified. Continue with X to sign in.");
  }, [mode]);
  const [destination, setDestination] = useState("/dashboard");
  useEffect(() => {
    setDestination(
      safeAccountRedirect(
        new URLSearchParams(window.location.search).get("next") ||
          sessionStorage.getItem("crowdzero:auth-next") ||
          undefined,
      ),
    );
  }, []);
  const authHref = (path: string) =>
    path + "?next=" + encodeURIComponent(destination);
  const signup = mode === "signup",
    password = !["forgot-password", "verify-email", "auth-error"].includes(
      mode,
    );
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (signup && !accepted) return;
    setBusy(true);
    setMessage("");
    const form = new FormData(e.currentTarget);
    const endpoint = (
      {
        login: "sign-in/email",
        signup: "sign-up/email",
        "forgot-password": "request-password-reset",
        "reset-password": "reset-password",
        "verify-email": "send-verification-email",
      } as Record<string, string>
    )[mode];
    const token = new URLSearchParams(window.location.search).get("token");
    sessionStorage.setItem("crowdzero:auth-next", destination);
    try {
      const r = await fetch("/api/auth/" + endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: form.get("email"),
          password: form.get("password"),
          newPassword: form.get("password"),
          name: form.get("name"),
          termsAccepted: signup && accepted,
          token,
          callbackURL: destination,
          redirectTo: "/reset-password",
        }),
      });
      if (!r.ok) {
        setMessage(
          "Unable to complete this request. Check your details and use your original sign-in method.",
        );
        return;
      }
      if (mode === "login") window.location.assign(destination);
      else if (mode === "reset-password")
        setMessage("Password updated. You can now sign in.");
      else
        setMessage(
          "If your account is eligible, check your email for the next step.",
        );
    } catch {
      setMessage("Connection unavailable. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  async function social(provider: string) {
    if (signup && !accepted) return;
    sessionStorage.setItem("crowdzero:auth-next", destination);
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/auth/sign-in/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          requestSignUp: signup,
          termsAccepted: signup && accepted,
          callbackURL: destination,
          newUserCallbackURL: destination,
          errorCallbackURL: "/auth/error",
        }),
      });
      const result = await r.json();
      if (!r.ok || !result.url) throw Error();
      window.location.assign(result.url);
    } catch {
      setMessage("This sign-in method is unavailable. Please try again later.");
      setBusy(false);
    }
  }
  return (
    <div>
      {signup && (
        <label className="signup-consent">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
          />
          <span>
            I accept the <Link href="/terms-of-service">Terms</Link> and
            acknowledge the <Link href="/privacy-policy">Privacy Policy</Link>.
          </span>
        </label>
      )}
      {["login", "signup"].includes(mode) && (
        <div className="public-actions">
          <button
            className="public-button"
            disabled={busy || !available.google || (signup && !accepted)}
            onClick={() => social("google")}
          >
            Continue with Google{!available.google ? " (unavailable)" : ""}
          </button>
          <button
            className="public-button"
            disabled={busy || !available.twitter || (signup && !accepted)}
            onClick={() => social("twitter")}
          >
            Continue with X{!available.twitter ? " (unavailable)" : ""}
          </button>
        </div>
      )}
      {mode !== "auth-error" && (
        <form onSubmit={submit} className="account-form">
          {signup && (
            <label>
              Name
              <input name="name" autoComplete="name" required maxLength={100} />
            </label>
          )}
          {mode !== "reset-password" && (
            <label>
              Email
              <input
                name="email"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
              />
            </label>
          )}
          {password && (
            <label>
              Password
              <input
                name="password"
                type={visible ? "text" : "password"}
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                minLength={12}
                maxLength={128}
                required
              />
              <button type="button" onClick={() => setVisible(!visible)}>
                {visible ? "Hide" : "Show"} password
              </button>
            </label>
          )}
          <button
            className="public-button"
            disabled={busy || !available.email || (signup && !accepted)}
          >
            {busy
              ? "Please wait…"
              : mode === "login"
                ? "Sign in"
                : signup
                  ? "Create account"
                  : "Continue"}
          </button>
          {!available.email && (
            <p>
              Email authentication is unavailable until the operator configures
              secure sessions, MongoDB and transactional email.
            </p>
          )}
        </form>
      )}
      <p role="status" aria-live="polite">
        {message}
      </p>
      <div className="public-actions">
        <Link href={authHref("/login")}>Sign in</Link>
        <Link href={authHref("/signup")}>Create account</Link>
        <Link href={authHref("/forgot-password")}>Forgot password?</Link>
        <Link href={authHref("/verify-email")}>Resend verification</Link>
      </div>
      <p>
        Each account uses its original authentication method.{" "}
        <Link href="/privacy-policy">Privacy</Link> ·{" "}
        <Link href="/terms-of-service">Terms</Link>
      </p>
    </div>
  );
}
