import { telegramChannelUrl } from "@/lib/telegram-public";
import { ThemeToggle } from "./theme-provider";
import { BrandMark } from "./brand-mark";
import { OpticalIllustration } from "./optical-illustration";
import { EvidenceArt } from "./evidence-art";
import {
  Layers3,
  ScanLine,
  ArrowRight,
  Split,
  Network,
  History,
  Fingerprint,
  ShieldCheck,
  ChevronDown,
  Send,
  ArrowUpRight,
} from "lucide-react";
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
          <BrandMark />
          <div className="brand-wordmark">
            CROWDZERO<small>MAKE SENSE OF THE MARKET</small>
          </div>
        </Link>
        <nav aria-label="Main navigation">
          <Link href="/">Home</Link>
          <Link href="/features">Features</Link>
          <Link href="/how-it-works">How it works</Link>
          <Link href="/developers">Developers</Link>
          <Link href="/docs">Resources</Link>
          <Link href="/#faq">FAQ</Link>
          <Link href="/#telegram">Telegram</Link>
        </nav>
        <div className="public-auth-actions">
          <ThemeToggle compact />
          <Link className="public-button public-login-button" href="/login">
            Login
          </Link>
          <Link className="public-button" href="/signup">
            Get started
          </Link>
        </div>
        <details className="public-mobile-menu">
          <summary aria-label="Open navigation">
            <span />
            <span />
          </summary>
          <nav aria-label="Mobile navigation">
            {[
              ["Home", "/"],
              ["Features", "/features"],
              ["How it works", "/how-it-works"],
              ["Developers", "/developers"],
              ["Resources", "/docs"],
              ["FAQ", "/#faq"],
              ["Telegram", "/#telegram"],
            ].map(([label, href]) => (
              <Link key={href} href={href}>
                {label}
              </Link>
            ))}
          </nav>
        </details>
      </header>
      {children}
      <footer className="public-footer">
        <div className="footer-main">
          <div className="footer-intro">
            <Link href="/" className="public-brand">
              <BrandMark />
              <div className="brand-wordmark">CROWDZERO</div>
            </Link>
            <p>
              Understand the traders.
              <br />
              Question the crowd.
              <br />
              Follow the evidence.
            </p>
            <a
              className="footer-telegram-link"
              href={telegramChannelUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Send size={15} aria-hidden="true" /> Join us on Telegram{" "}
              <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </div>
          <nav className="footer-navigation" aria-label="Footer">
            {[
              {
                title: "Explore",
                links: [
                  ["Home", "/"],
                  ["Features", "/features"],
                  ["How it works", "/how-it-works"],
                  ["Methodology", "/methodology"],
                  ["About us", "/about"],
                ],
              },
              {
                title: "Resources",
                links: [
                  ["Developers", "/developers"],
                  ["Documentation", "/docs"],
                  ["Integrations", "/integrations"],
                  ["FAQ", "/faq"],
                  ["Contact", "/contact"],
                ],
              },
              {
                title: "Trust & legal",
                links: [
                  ["Privacy", "/privacy"],
                  ["Terms", "/terms"],
                  ["Cookies", "/cookies"],
                  ["Disclaimer", "/disclaimer"],
                  ["Risk disclosure", "/risk-disclosure"],
                  ["Data sources", "/data-sources"],
                  ["Security", "/security"],
                ],
              },
            ].map((group) => (
              <div className="footer-link-group" key={group.title}>
                <h3>{group.title}</h3>
                <ul>
                  {group.links.map(([label, href]) => (
                    <li key={href}>
                      <Link href={href}>{label}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} CROWDZERO</span>
          <p>
            Financial information only. No investment advice or guaranteed
            returns.
          </p>
        </div>
      </footer>
    </div>
  );
}
export function Landing() {
  return (
    <PublicShell>
      <main id="main" className="landing-page">
        <section className="public-hero">
          <div className="hero-copy">
            <p className="public-eyebrow">Social trading intelligence</p>
            <h1>
              <span>Don’t just follow</span> <span>the crowd.</span>{" "}
              <em>Know who beats it.</em>
            </h1>
            <p className="public-lead">
              Identify credible traders. See what they’re betting on. Uncover
              shared risk and inspect the evidence behind every signal.
            </p>
            <div className="public-actions">
              <Link className="public-button" href="/dashboard">
                Explore the platform <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <Link className="hero-guide-link" href="/how-it-works">
                Learn how it works <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>
          <OpticalIllustration />
        </section>
        <nav
          className="platform-guide"
          aria-label="Product workflow illustration"
        >
          <div className="platform-guide-links">
            {[
              {
                title: "Trader track records",
                slug: "reputation",
                Icon: Fingerprint,
              },
              {
                title: "What traders are buying",
                slug: "consensus",
                Icon: Split,
              },
              { title: "Risks they share", slug: "exposure", Icon: Network },
              { title: "Past results", slug: "proof", Icon: History },
            ].map(({ title, slug, Icon }) => (
              <Link key={slug} href={`/features/${slug}`}>
                <Icon size={20} aria-hidden="true" />
                <span>{title}</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            ))}
          </div>
          <small>
            How the platform works. These are illustrations, not live results.
          </small>
        </nav>
        <section className="public-section market-problems">
          <p className="public-eyebrow">THE PROBLEM WITH FOLLOWING</p>
          <h2>
            Attention is easy to count.
            <br />
            Skill takes evidence.
          </h2>
          <div className="public-grid">
            {[
              {
                Icon: ScanLine,
                title: "Popularity ≠ performance",
                text: "Follower counts and raw win rates leave out the difficulty of a call.",
              },
              {
                Icon: Split,
                title: "Consensus hides disagreement",
                text: "Credible traders can disagree with the headline crowd and with each other.",
              },
              {
                Icon: Network,
                title: "More tickers, same risk",
                text: "Apparently diversified positions can share the same underlying theme.",
              },
              {
                Icon: History,
                title: "Hindsight weakens evidence",
                text: "Retrospective calls and signals without a transparent record deserve scrutiny.",
              },
            ].map(({ Icon, title, text }) => (
              <article key={title}>
                <span className="feature-card-icon">
                  <Icon size={24} aria-hidden="true" />
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="public-section" id="engines">
          <p className="public-eyebrow">FIVE WAYS TO UNDERSTAND THE MARKET</p>
          <h2>
            Follow the evidence.
            <br />
            All the way through.
          </h2>
          <div className="engine-grid">
            {engines.map((engine) => (
              <article key={engine.slug} className="public-engine">
                <EvidenceArt variant={engine.slug} />
                <div className="engine-copy">
                  <p className="public-engine-index">{engine.name}</p>
                  <h3>{engine.title}</h3>
                  <p className="public-lead">{engine.description}</p>
                  <p>{engine.summary}</p>
                  <div className="public-actions">
                    <Link href={`/features/${engine.slug}`}>
                      Explore {engine.name.toLowerCase()}
                      <ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                    <Link href={`/dashboard/${engine.workspace}`}>
                      Open workspace
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
        <section className="public-section public-process">
          <p className="public-eyebrow">FROM SOURCE TO SIGNAL</p>
          <h2>From trading history to useful insights.</h2>
          <ol>
            {workflow.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ol>
          <p>
            We show you where the data comes from and where it has gaps. A
            smaller sample or a missing result is always part of the story.
          </p>
          <Link href="/methodology">Read the methodology</Link>
        </section>
        <section className="public-section market-coverage">
          <h2>
            A broad market lens.
            <br />
            An honest view of coverage.
          </h2>
          <ul className="market-classes" aria-label="Market coverage">
            {[
              "Cryptocurrency",
              "Stocks",
              "Indices",
              "Commodities",
              "Foreign exchange",
            ].map((market) => (
              <li key={market}>{market}</li>
            ))}
          </ul>
          <p>
            Explore different markets in one place. Available assets depend on
            the data connected to this workspace. Each view shows what’s
            available.
          </p>
        </section>
        <section className="public-section market-interfaces">
          <p className="public-eyebrow">FOR PEOPLE AND THEIR TOOLS</p>
          <h2>
            Evidence for people.
            <br />
            Interfaces for agents.
          </h2>
          <div className="public-grid">
            <article>
              <span className="feature-card-icon">
                <Layers3 size={24} />
              </span>
              <h3>REST and MCP</h3>
              <p>
                Connect your app or AI tools to trader scores, market views and
                reports using our API and MCP tools.
              </p>
              <Link href="/developers">Developer interfaces</Link>
            </article>
            <article>
              <span className="feature-card-icon">
                <ShieldCheck size={24} />
              </span>
              <h3>Updates where you need them</h3>
              <p>
                Bring permitted market updates into Telegram, X or your own
                tools when these connections are enabled for your workspace.
              </p>
              <Link href="/integrations">Integration requirements </Link>
            </article>
          </div>
        </section>
        <section
          className="public-section home-personal"
          aria-labelledby="home-personal-title"
        >
          <div className="home-personal-heading">
            <p className="public-eyebrow">MAKE IT YOURS</p>
            <h2 id="home-personal-title">
              Your follows.
              <br />
              Your questions.
            </h2>
          </div>
          <div className="home-personal-copy">
            <p className="public-lead">
              Follow traders, organize your watchlists and save market reports.
              See what the traders you follow have in common.
            </p>
            <p>
              Choose the updates you care about and a schedule that suits you.
              Read notifications in your workspace, or receive email and
              Telegram alerts when enabled.
            </p>
            <Link className="public-button" href="/signup">
              Create an account <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
          </div>
        </section>
        <section
          className="public-section home-telegram"
          id="telegram"
          aria-labelledby="home-telegram-title"
        >
          <div className="home-telegram-copy">
            <p className="public-eyebrow">STAY IN THE LOOP</p>
            <h2 id="home-telegram-title">
              The market moves.
              <br />
              Keep up on Telegram.
            </h2>
            <p className="public-lead">
              Get CROWDZERO market alerts in one shared broadcast feed. Follow
              along without creating an account or connecting the bot.
            </p>
            <a
              className="public-button"
              href={telegramChannelUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Join the Telegram channel{" "}
              <ArrowUpRight size={17} aria-hidden="true" />
            </a>
          </div>
          <aside
            className="home-telegram-card"
            aria-label="About the Telegram channel"
          >
            <span className="home-telegram-icon">
              <Send size={28} aria-hidden="true" />
            </span>
            <p className="public-eyebrow">CROWDZERO ALERTS</p>
            <h3>One feed. A shared view.</h3>
            <p>
              Platform market alerts, delivered to the channel for everyone to
              follow.
            </p>
            <div className="home-telegram-personal">
              <strong>Want updates tailored to you?</strong>
              <p>
                Connect the Telegram bot in your account settings, then choose
                alerts for your follows and watchlists.
              </p>
              <Link href="/dashboard/settings#account-connections">
                Set up personal alerts{" "}
                <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </aside>
        </section>
        <section
          className="public-section home-faq"
          id="faq"
          aria-labelledby="home-faq-title"
        >
          <div>
            <p className="public-eyebrow">A FEW THINGS TO KNOW</p>
            <h2 id="home-faq-title">
              Your questions,
              <br />
              answered.
            </h2>
            <p>Get to know the platform before you explore.</p>
            <Link href="/faq">
              More questions and answers{" "}
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <div className="home-faq-list">
            {[
              [
                "What is CROWDZERO?",
                "CROWDZERO helps you inspect trader track records, compare market views and uncover shared risk, with evidence behind the analysis.",
              ],
              [
                "Does CROWDZERO place trades for me?",
                "No. CROWDZERO provides market analysis. It does not execute trades or manage your portfolio.",
              ],
              [
                "What does a Verified trader mean?",
                "A reputation score of at least 80 with at least 25 qualifying calls under the current methodology. It is a data threshold, not an endorsement or guarantee.",
              ],
              [
                "Is the Telegram channel different from the bot?",
                "Yes. The channel shares platform market alerts with everyone who joins. The bot connects to your account for personal alerts and commands such as /score and /consensus.",
              ],
              [
                "Do signals guarantee returns?",
                "No. Historical results have limitations, and fixed-window returns exclude costs, funding, leverage and position sizing. Inspect the evidence and sample behind each signal.",
              ],
            ].map(([question, answer]) => (
              <details className="home-faq-item" key={question}>
                <summary>
                  {question}
                  <ChevronDown size={18} aria-hidden="true" />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="public-section public-final">
          <h2>
            Make your next question
            <br />a better one.
          </h2>
          <p>
            Sign in to explore trader track records, current positions and the
            details behind market updates.
          </p>
          <Link className="public-button" href="/dashboard">
            Explore the workspace
          </Link>
          <Link href="/faq">Frequently asked questions </Link>
        </section>
      </main>
    </PublicShell>
  );
}
