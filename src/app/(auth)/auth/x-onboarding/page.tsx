import { EvidenceArt } from "@/components/evidence-art";
import { PublicShell } from "@/components/public-site";
import { XOnboarding } from "@/components/x-onboarding";
export const metadata = {
  title: "Verify your email for X sign-in",
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <PublicShell>
      <main id="main" className="auth-stage">
        <aside className="auth-story">
          <span className="context-label">ONE MORE STEP</span>
          <h2>
            Your identity.
            <br />
            <em>Verified.</em>
          </h2>
          <EvidenceArt variant="reputation" />
          <p>
            A confirmed email keeps account updates and your research connected
            to you.
          </p>
        </aside>
        <div className="auth-card">
          <h1>Complete your X account.</h1>
          <XOnboarding />
        </div>
      </main>
    </PublicShell>
  );
}
