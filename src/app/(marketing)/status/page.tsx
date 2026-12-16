import { PublicShell } from "@/components/public-site";
export const dynamic = "force-dynamic";
export const metadata = { title: "Service status" };
export default function Page() {
  return (
    <PublicShell>
      <main id="main" className="public-article">
        <h1>Service availability</h1>
        <p>
          This page confirms that the web application can serve this request. It
          does not establish continuous uptime or external provider
          availability.
        </p>
        <section>
          <h2>Analytics</h2>
          <p>
            Inspect the workspace source coverage and timestamps for actual data
            freshness. No synthetic uptime statistics are displayed.
          </p>
        </section>
        <section>
          <h2>External integrations</h2>
          <p>
            Google, X, Telegram, Brevo and market feeds require operator
            configuration. Successful credentials alone do not verify live
            delivery or identity flows. Private diagnostics are restricted to
            administrators.
          </p>
        </section>
        <p>Rendered at {new Date().toISOString()}</p>
      </main>
    </PublicShell>
  );
}
