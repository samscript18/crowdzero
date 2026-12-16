import { PublicShell } from "@/components/public-site";
import { XOnboarding } from "@/components/x-onboarding";
export const metadata = {
  title: "Verify your email for X sign-in",
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <PublicShell>
      <main id="main" className="public-article">
        <h1>Complete your X account.</h1>
        <XOnboarding />
      </main>
    </PublicShell>
  );
}
