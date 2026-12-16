import Link from "next/link";
import { engines, workflow } from "@/lib/public-content";
export function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="public-site">
      <a href="#main" className="skip-public">
        Skip to content
      </a>
      <header className="public-header">
        <Link href="/" className="public-brand">
          CROWDZERO<span>THE AUDIT LAYER</span>
        </Link>
        <nav aria-label="Main navigation">
          <Link href="/features">Features</Link>
          <Link href="/how-it-works">How it works</Link>
          <Link href="/developers">Developers</Link>
          <Link href="/docs">Resources</Link>
          <Link href="/login">Login</Link>
          <Link href="/signup">Get started</Link>
        </nav>
        <Link className="public-button" href="/dashboard">
          Explore platform ↗
        </Link>
      </header>
      {children}
      <footer className="public-footer">
        <div>
          <Link href="/" className="public-brand">
            CROWDZERO
          </Link>
          <p>
            Know who beats the crowd, what they believe,
            <br />
            and the risk beneath it.
          </p>
        </div>
        <nav aria-label="Footer">
          {[
            "about",
            "features",
            "methodology",
            "integrations",
            "developers",
            "docs",
            "faq",
            "contact",
            "privacy",
            "terms",
            "cookies",
            "disclaimer",
            "risk-disclosure",
            "data-sources",
            "security",
          ].map((p) => (
            <Link key={p} href={"/" + p}>
              {p.replaceAll("-", " ")}
            </Link>
          ))}
        </nav>
        <p>
          Financial information only. No investment advice or guaranteed
          returns.
          <br />© {new Date().getFullYear()} CROWDZERO
        </p>
      </footer>
    </div>
  );
}
export function Landing() {
  return (
    <PublicShell>
      <main id="main">
        <section className="public-hero">
          <p className="public-eyebrow">SOCIAL TRADING, UNDER SCRUTINY</p>
          <h1>
            Don’t just follow
            <br />
            the crowd.
            <br />
            <em>Know who beats it.</em>
          </h1>
          <p className="public-lead">
            Identify credible traders. See what they’re betting on. Uncover
            shared risk and inspect the evidence behind every signal.
          </p>
          <div className="public-actions">
            <Link className="public-button" href="/dashboard">
              Explore the platform ↗
            </Link>
            <Link href="/how-it-works">Learn how it works →</Link>
          </div>
          <div
            className="public-illustration"
            aria-label="Product workflow illustration"
          >
            <span>AN EVIDENCE TRAIL, NOT A TRADE RECOMMENDATION</span>
            <div>
              {[
                "Trader credibility",
                "Collective beliefs",
                "Hidden exposure",
                "Historical proof",
              ].map((x, i) => (
                <p key={x}>
                  <small>0{i + 1}</small>
                  {x}
                  <b>↗</b>
                </p>
              ))}
            </div>
            <small>Product illustration · no simulated market findings</small>
          </div>
        </section>
        <section className="public-section">
          <p className="public-eyebrow">THE PROBLEM WITH FOLLOWING</p>
          <h2>
            Attention is easy to count.
            <br />
            Skill takes evidence.
          </h2>
          <div className="public-grid">
            {[
              [
                "Popularity ≠ performance",
                "Follower counts and raw win rates leave out the difficulty of a call.",
              ],
              [
                "Consensus hides disagreement",
                "Credible traders can disagree with the headline crowd and with each other.",
              ],
              [
                "More tickers, same risk",
                "Apparently diversified positions can share the same underlying theme.",
              ],
              [
                "Hindsight weakens evidence",
                "Retrospective calls and signals without a transparent record deserve scrutiny.",
              ],
            ].map(([a, b]) => (
              <article key={a}>
                <h3>{a}</h3>
                <p>{b}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="public-section" id="engines">
          <p className="public-eyebrow">FIVE ANALYTICAL ENGINES</p>
          <h2>
            Follow the evidence.
            <br />
            All the way through.
          </h2>
          {engines.map((e, i) => (
            <article key={e.slug} className="public-engine">
              <div className="public-engine-index">
                0{i + 1} / {e.name}
              </div>
              <div>
                <h3>{e.title}</h3>
                <p className="public-lead">{e.description}</p>
                <p>{e.paragraphs[0]}</p>
                <p>{e.paragraphs[1]}</p>
                <div className="public-actions">
                  <Link href={"/features/" + e.slug}>
                    Explore {e.name.toLowerCase()} →
                  </Link>
                  <Link href={"/dashboard/" + e.workspace}>
                    Open workspace ↗
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </section>
        <section className="public-section public-process">
          <p className="public-eyebrow">FROM SOURCE TO SIGNAL</p>
          <h2>Reconstruct. Evaluate. Verify.</h2>
          <ol>
            {workflow.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ol>
          <p>
            Every step depends on source coverage. Historical reconstruction,
            sample sizes and missing outcomes remain part of the evidence.
          </p>
          <Link href="/methodology">Read the methodology →</Link>
        </section>
        <section className="public-section">
          <h2>
            A broad market lens.
            <br />
            An honest view of coverage.
          </h2>
          <p className="public-lead">
            Cryptocurrency · Stocks · Indices · Commodities · Foreign exchange
          </p>
          <p>
            These are supported asset classifications. Actual coverage depends
            on the synchronized source dataset and configured market feeds. The
            workspace shows available evidence and empty states.
          </p>
        </section>
        <section className="public-section">
          <p className="public-eyebrow">BUILT FOR INVESTIGATION</p>
          <h2>
            Evidence for people.
            <br />
            Interfaces for agents.
          </h2>
          <div className="public-grid">
            <article>
              <h3>REST and MCP</h3>
              <p>
                Read structured scores, consensus, exposure and signal records
                through existing endpoints and standard MCP tools.
              </p>
              <Link href="/developers">Developer interfaces →</Link>
            </article>
            <article>
              <h3>Intelligence distribution</h3>
              <p>
                Telegram and X integrations distribute evidence when configured
                and authorized. Publishing is disabled by default. Agent
                adapters support elizaOS and Virtuals GAME consumer projects.
              </p>
              <Link href="/integrations">Integration requirements →</Link>
            </article>
          </div>
        </section>
        <section className="public-section">
          <p className="public-eyebrow">MAKE THE EVIDENCE RELEVANT</p>
          <h2>Your follows. Your questions.</h2>
          <p className="public-lead">
            Create an account to follow traders, maintain asset and theme
            watchlists, save intelligence reports and investigate shared
            exposure.
          </p>
          <p>
            Persistent notifications bring relevant changes into your workspace.
            Configure categories, thresholds, frequency, quiet hours and
            timezone. Telegram linking uses short-lived, single-use tokens;
            email and Telegram delivery require operator configuration and your
            chosen preferences.
          </p>
          <Link className="public-button" href="/signup">
            Create an account →
          </Link>
        </section>
        <section className="public-section public-final">
          <h2>
            Make your next question
            <br />a better one.
          </h2>
          <p>
            Start with public analytics. Inspect the sample, the thesis and the
            historical record.
          </p>
          <Link className="public-button" href="/dashboard">
            Explore the workspace ↗
          </Link>
          <Link href="/faq">Frequently asked questions →</Link>
        </section>
      </main>
    </PublicShell>
  );
}
