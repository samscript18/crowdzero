import { PublicShell } from "./public-site";
import { AuthForm } from "./auth-form";
import { authAvailability } from "@/lib/auth";
export function AuthPage({ mode }: { mode: string }) {
  const title = (
    {
      login: "Welcome back.",
      signup: "Start with evidence.",
      "forgot-password": "Reset your password.",
      "reset-password": "Choose a new password.",
      "verify-email": "Verify your email.",
      "auth-error": "Sign-in could not be completed.",
    } as Record<string, string>
  )[mode];
  return (
    <PublicShell>
      <main id="main" className="public-article">
        <h1>{title}</h1>
        <AuthForm mode={mode} available={authAvailability()} />
      </main>
    </PublicShell>
  );
}
