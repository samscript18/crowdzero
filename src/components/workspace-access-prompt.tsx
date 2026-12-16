import { WorkspaceContext } from "./workspace-context";
import { LockKeyhole } from "lucide-react";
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
  reason: "guest" | "unavailable";
}) {
  const next = safeAccountRedirect(destination);
  return (
    <>
      <div className="page-head">
        <div>
          <span className="eyebrow">YOUR WORKSPACE</span>
          <h1>{workspaceTitles[page]}</h1>
          <p className="subtitle">{personalDescriptions[page]}</p>
        </div>
      </div>
      <WorkspaceContext page={page} />
      <section className="panel access-panel">
        <div className="empty">
          <span className="empty-icon">
            <LockKeyhole size={24} />
          </span>
          <h2>
            {reason === "guest"
              ? "Sign in to your personal workspace"
              : "Account data is temporarily unavailable"}
          </h2>
          <p>
            {reason === "guest"
              ? "Your follows, watchlists, saved reports and notifications are private. Sign in to continue here."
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
