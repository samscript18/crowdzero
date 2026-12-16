import Link from "next/link";
import {
  workspaceTitles,
  personalDescriptions,
} from "@/lib/workspace-navigation";
import { safeAccountRedirect } from "@/lib/auth-policy";
export function WorkspaceAccessPrompt({
  page,
  destination,
  reason,
}: {
  page: string;
  destination: string;
  reason: "guest" | "terms" | "unavailable";
}) {
  const next = safeAccountRedirect(destination);
  return (
    <>
      <div className="page-head">
        <div>
          <span className="eyebrow">PERSONAL WORKSPACE</span>
          <h1>{workspaceTitles[page]}</h1>
          <p className="subtitle">{personalDescriptions[page]}</p>
        </div>
      </div>
      <section className="panel">
        <div className="empty">
          <h2>
            {reason === "guest"
              ? "Sign in to your personal workspace"
              : reason === "terms"
                ? "Complete your account setup"
                : "Account data is temporarily unavailable"}
          </h2>
          <p>
            {reason === "guest"
              ? "Your follows, watchlists, saved reports and notifications are private. Sign in to continue here."
              : reason === "terms"
                ? "Accept the current Terms of Service and acknowledge the Privacy Policy in account settings before using personal intelligence."
                : "Your account could not be verified for this request. Retry when the account connection is available; no private data has been shown."}
          </p>
          <div className="workspace-actions">
            {reason === "guest" ? (
              <>
                <Link
                  className="button primary"
                  href={"/login?next=" + encodeURIComponent(next)}
                >
                  Login
                </Link>
                <Link
                  className="button"
                  href={"/signup?next=" + encodeURIComponent(next)}
                >
                  Sign Up
                </Link>
              </>
            ) : reason === "terms" ? (
              <Link
                className="button primary"
                href={"/dashboard/settings?next=" + encodeURIComponent(next)}
              >
                Complete account setup
              </Link>
            ) : (
              <Link className="button" href={next}>
                Retry account connection
              </Link>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
