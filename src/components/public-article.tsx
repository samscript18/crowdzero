import Link from "next/link";
import {
  BookOpen,
  Code2,
  Layers3,
  ArrowUpRight,
  Mail,
  ChevronDown,
} from "lucide-react";
import { engines, type PublicArticle as Article } from "@/lib/public-content";
import { EvidenceArt } from "./evidence-art";
const legal = [
  "privacy",
  "privacy-policy",
  "terms",
  "terms-of-service",
  "cookies",
  "cookie-policy",
  "acceptable-use",
  "disclaimer",
  "risk-disclosure",
];
export function PublicArticle({
  article: a,
  slug,
  supportEmail,
}: {
  article: Article;
  slug: string[];
  supportEmail?: string;
}) {
  const page = slug[0],
    isLegal = legal.includes(page),
    isFeature = page === "features",
    isDocs = ["docs", "developers", "integrations"].includes(page);
  const type = isLegal
    ? "policy"
    : page === "faq"
      ? "faq"
      : page === "how-it-works"
        ? "workflow"
        : isDocs
          ? "reference"
          : isFeature
            ? "feature"
            : page;
  return (
    <main
      id="main"
      className={`editorial-page editorial-${type} ${isFeature && !slug[1] ? "feature-directory" : ""}`}
    >
      <header className="editorial-hero">
        <div>
          <Link className="editorial-breadcrumb" href="/">
            CROWDZERO <span>/ {slug.join(" / ").replaceAll("-", " ")}</span>
          </Link>
          <p className="public-eyebrow">
            {isLegal
              ? "TRANSPARENCY & TRUST"
              : isDocs
                ? "CONNECT YOUR TOOLS"
                : "GET TO KNOW CROWDZERO"}
          </p>
          <h1>{a.title}</h1>
          <p className="public-lead">{a.intro}</p>
          {!isLegal && (
            <Link
              className="editorial-link"
              href={
                page === "docs" ? "#section-0" : isDocs ? "/docs" : "/dashboard"
              }
            >
              {page === "docs"
                ? "Go to quick start"
                : isDocs
                  ? "Explore the documentation"
                  : "Open the workspace"}
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          )}
        </div>
        {!isLegal && page !== "faq" && (
          <EvidenceArt variant={slug[1] || page} />
        )}
      </header>
      <div className="editorial-layout">
        <aside className="article-index">
          <span className="index-label">IN THIS GUIDE</span>
          {a.sections.map((s, i) => (
            <a key={s.title} href={`#section-${i}`}>
              <span>{String(i + 1).padStart(2, "0")}</span>
              {s.title}
            </a>
          ))}
        </aside>
        <div className="editorial-body">
          {a.sections.map((s, i) =>
            page === "faq" ? (
              <details
                id={`section-${i}`}
                className="faq-item"
                key={s.title}
                open={i === 0}
              >
                <summary>
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  {s.title}
                  <ChevronDown size={18} />
                </summary>
                <p>{s.text}</p>
              </details>
            ) : (
              <section
                id={`section-${i}`}
                className="editorial-section"
                key={s.title}
              >
                <div className="section-number">
                  {String(i + 1).padStart(2, "0")}
                  <span>
                    {" "}
                    /{" "}
                    {isLegal
                      ? "SECTION"
                      : page === "how-it-works"
                        ? "STAGE"
                        : "GUIDE"}
                  </span>
                </div>
                <div>
                  <h2>{s.title}</h2>
                  <p>
                    {isFeature && !slug[1] && engines[i]
                      ? engines[i].description
                      : s.text}
                  </p>
                  {isFeature && !slug[1] && engines[i] && (
                    <>
                      <EvidenceArt variant={engines[i].slug} />
                      <Link
                        className="editorial-link"
                        href={`/features/${engines[i].slug}`}
                      >
                        Inside {engines[i].name}
                      </Link>
                    </>
                  )}
                  {isDocs && (
                    <div className="reference-route">
                      <Code2 size={17} />
                      <code>
                        {page === "developers"
                          ? ["/api/v1", "/api/mcp", "integrations/"][i % 3]
                          : page === "docs"
                            ? [
                                "npm ci && npm run dev",
                                "GET /api/v1/traders?window=7D",
                                "docs/deployment.md",
                              ][i % 3]
                            : [
                                "/api/v1 · /api/mcp",
                                "integrations/",
                                "Telegram · X",
                              ][i % 3]}
                      </code>
                    </div>
                  )}
                </div>
              </section>
            ),
          )}
          {page === "contact" && (
            <div className="contact-card">
              <Mail size={30} />
              <h2>Let’s get you to the right place.</h2>
              {supportEmail ? (
                <a className="public-button" href={`mailto:${supportEmail}`}>
                  Contact support
                </a>
              ) : (
                <p role="status">
                  The operator has not configured a support email. Contact
                  delivery is currently unavailable.
                </p>
              )}
              <Link href="/faq">Browse common questions</Link>
            </div>
          )}
        </div>
      </div>
      <div className="resource-strip">
        {[
          [BookOpen, "How scores work", "/methodology"],
          [Layers3, "Explore the features", "/features"],
          [Code2, "Connect your tools", "/developers"],
        ].map(([Icon, title, href]) => {
          const I = Icon as typeof BookOpen;
          return (
            <Link key={String(href)} href={String(href)}>
              <I size={22} />
              <span>{String(title)}</span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          );
        })}
      </div>
    </main>
  );
}
