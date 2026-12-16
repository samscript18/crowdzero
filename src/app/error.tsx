"use client";
import { useEffect } from "react";
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("CROWDZERO page failed", error.digest ?? "unknown");
  }, [error.digest]);
  return (
    <main className="loading-screen">
      <span className="state-symbol">!</span>
      <h1>We couldn’t load this page.</h1>
      <p>Your workspace is safe. Try the request again.</p>
      <button className="button primary" onClick={reset}>
        Try again
      </button>
      <a className="text-link" href="/">
        Go to homepage
      </a>
    </main>
  );
}
