import { BrandMark } from "./brand-mark";
import { EvidenceArt } from "./evidence-art";
import { PublicShell } from "./public-site";
import { AuthForm } from "./auth-form";
import { authAvailability } from "@/lib/auth";
export function AuthPage({ mode }: { mode: string }) {
  const title = (
    {
      login: "Welcome back.",
      signup: "Create your account.",
      "forgot-password": "Reset your password.",
      "reset-password": "Choose a new password.",
      "verify-email": "Verify your email.",
      "auth-error": "Sign-in could not be completed.",
    } as Record<string, string>
  )[mode];
  return (
    <PublicShell>
      <main id="main" className={`auth-stage auth-${mode}`}>
        <aside className="auth-story">
          <span className="context-label">KEEP YOUR RESEARCH TOGETHER</span>
          <h2>
            Less noise.
            <br />
            A clearer picture.
            <br />
            <em>Better questions.</em>
          </h2>
          <EvidenceArt variant={mode === "signup" ? "reputation" : "proof"} />
          <p>
            Follow traders, spot shared risks and save the reports you want to
            come back to.
          </p>
          <div className="auth-story-footer">
            <BrandMark /> YOUR FOLLOWS. YOUR LISTS. YOUR RESEARCH.
          </div>
        </aside>
        <div className="auth-card">
          <p className="public-eyebrow">YOUR WORKSPACE</p>
          <h1>{title}</h1>
          <p className="auth-intro">
            {mode === "signup"
              ? "Follow traders and save the research that matters to you."
              : mode === "login"
                ? "Sign in to pick up where you left off."
                : "Keep your account secure. Follow the steps below."}
          </p>
          <AuthForm mode={mode} available={authAvailability()} />
        </div>
      </main>
    </PublicShell>
  );
}
