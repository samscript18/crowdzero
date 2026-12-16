import Link from "next/link";
import { Activity, Database, PlugZap } from "lucide-react";
import { PublicShell } from "@/components/public-site";
export const dynamic = "force-dynamic";
export const metadata = { title: "Service status" };
export default function Page() {
  return (
    <PublicShell>
      <main id="main" className="public-article status-page">
        <p className="public-eyebrow">SYSTEM OBSERVABILITY</p>
        <h1>Service availability</h1>
        <div className="status-overview">
          <Activity size={24} />
          <div>
            <strong>Web application is responding</strong>
            <span>This request was served successfully.</span>
          </div>
          <span className="status-pill">OBSERVED NOW</span>
        </div>
        <p>
          This page confirms that the web application can serve this request. It
          does not establish continuous uptime or external provider
          availability.
        </p>
        <section>
          <Database size={24} />
          <h2>Analytics</h2>
          <p>
            Inspect the workspace source coverage and timestamps for actual data
            freshness. No synthetic uptime statistics are displayed.
          </p>
        </section>
        <section>
          <PlugZap size={24} />
          <h2>External integrations</h2>
          <p>
            Google, X, Telegram, Brevo and market feeds require operator
            configuration. Successful credentials alone do not verify live
            delivery or identity flows. Private diagnostics are restricted to
            administrators.
          </p>
        </section>
        <p className="status-timestamp">
          REQUEST TIMESTAMP / {new Date().toISOString()}
        </p>
        <Link className="public-button" href="/dashboard/source-status">
          Inspect source coverage
        </Link>
      </main>
    </PublicShell>
  );
}
