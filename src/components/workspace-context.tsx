import Link from "next/link";
import {
  ArrowUpRight,
  Fingerprint,
  ScanLine,
  Layers3,
  BookOpen,
  Bell,
  Radar,
  Bookmark,
  ShieldCheck,
  Users,
} from "lucide-react";
import { EvidenceArt } from "./evidence-art";
const contexts: Record<
  string,
  {
    label: string;
    title: string;
    text: string;
    steps: string[];
    href: string;
    cta: string;
    icon: typeof Radar;
  }
> = {
  overview: {
    label: "START HERE",
    title: "Get to know the traders behind the trades.",
    text: "Compare track records, see where traders disagree and spot risks they share.",
    steps: ["Trader track records", "Trader positions", "Source details"],
    href: "/dashboard/traders",
    cta: "Explore traders",
    icon: Radar,
  },
  traders: {
    label: "TRADER TRACK RECORDS",
    title: "See the record behind each trader.",
    text: "Check scores alongside the number of past calls and how well they were recorded.",
    steps: ["Score against the crowd", "Past calls", "Record quality"],
    href: "/features/reputation",
    cta: "How reputation works",
    icon: Fingerprint,
  },
  consensus: {
    label: "MARKET OPINIONS",
    title: "See where traders agree and disagree.",
    text: "Compare all traders with a view that gives higher-scoring traders more weight.",
    steps: ["All traders", "Score-weighted view", "Where views differ"],
    href: "/features/consensus",
    cta: "Understand consensus",
    icon: ScanLine,
  },
  exposure: {
    label: "SHARED RISKS",
    title: "Different assets. Shared risk.",
    text: "Find the market themes that connect different assets and traders.",
    steps: ["Shared themes", "Position counts", "Data coverage"],
    href: "/features/exposure",
    cta: "Understand exposure",
    icon: Layers3,
  },
  proof: {
    label: "PAST RESULTS",
    title: "See how earlier calls turned out.",
    text: "Review wins, losses and gaps in the history. Past results do not guarantee future returns.",
    steps: ["Historical tests", "Number of examples", "Losses included"],
    href: "/methodology",
    cta: "How we check results",
    icon: ShieldCheck,
  },
  reports: {
    label: "MARKET UPDATES",
    title: "Catch up on changes that matter.",
    text: "Read a market update, then open its source to see the full story.",
    steps: ["What changed", "Original sources", "Past results"],
    href: "/features/intelligence",
    cta: "About market reports",
    icon: BookOpen,
  },
  following: {
    label: "TRADERS YOU FOLLOW",
    title: "Keep up with the traders you follow.",
    text: "Save traders here so you can return to their records and current positions.",
    steps: ["Discover traders", "Review past calls", "Follow their updates"],
    href: "/dashboard/traders",
    cta: "Discover traders",
    icon: Users,
  },
  watchlist: {
    label: "YOUR WATCHLISTS",
    title: "Organize what matters to you.",
    text: "Keep assets, traders and market themes together in lists that make sense to you.",
    steps: ["Create a list", "Add items", "Review shared themes"],
    href: "/dashboard/consensus",
    cta: "Explore assets",
    icon: Layers3,
  },
  saved: {
    label: "YOUR SAVED REPORTS",
    title: "Keep the reports you want to revisit.",
    text: "Save useful market reports and return to their sources whenever you need them.",
    steps: ["Discover findings", "Save a report", "Read it again"],
    href: "/dashboard/reports",
    cta: "Browse reports",
    icon: Bookmark,
  },
  notifications: {
    label: "YOUR NOTIFICATIONS",
    title: "Your latest updates, all in one place.",
    text: "Read market updates and account messages in your private inbox.",
    steps: ["Review updates", "View details", "Choose your alerts"],
    href: "/dashboard/alerts",
    cta: "Manage preferences",
    icon: Bell,
  },
  alerts: {
    label: "YOUR ALERT SETTINGS",
    title: "Choose what you hear about.",
    text: "Pick the updates you want, where they arrive and when you want a break.",
    steps: ["Choose categories", "Set your limits", "Control delivery"],
    href: "/dashboard/notifications",
    cta: "Open your inbox",
    icon: Bell,
  },
  "my-exposure": {
    label: "RISKS ACROSS YOUR FOLLOWS",
    title: "Find the risks your followed traders share.",
    text: "See shared market themes across traders you follow. These are position counts, not the value of your investments.",
    steps: ["Followed traders", "Shared themes", "Position counts"],
    href: "/dashboard/following",
    cta: "Review follows",
    icon: Layers3,
  },
  account: {
    label: "YOUR ACCOUNT",
    title: "Keep your account up to date.",
    text: "Update your profile, review signed-in devices and manage your privacy.",
    steps: ["Profile", "Security", "Privacy controls"],
    href: "/security",
    cta: "How we protect accounts",
    icon: ShieldCheck,
  },
  "source-status": {
    label: "DATA STATUS",
    title: "See when your data was last updated.",
    text: "Check which records are available and whether any recent updates are missing.",
    steps: ["Last update", "Available records", "Missing history"],
    href: "/data-sources",
    cta: "About our data",
    icon: Radar,
  },
  integrations: {
    label: "CONNECTED TOOLS",
    title: "Use market research in your own tools.",
    text: "Find the API, MCP tools and setup guides for your app or agent.",
    steps: ["REST", "MCP", "Agent adapters"],
    href: "/developers",
    cta: "Developer resources",
    icon: ScanLine,
  },
  methodology: {
    label: "HOW SCORES WORK",
    title: "Understand what goes into a score.",
    text: "Learn how we score past calls, compare traders and account for missing data.",
    steps: ["Scoring", "Trading history", "Result checks"],
    href: "/methodology",
    cta: "Read the methodology",
    icon: BookOpen,
  },
};
export function WorkspaceContext({
  page,
  compact = false,
}: {
  page: string;
  compact?: boolean;
}) {
  const c =
    contexts[page === "settings" ? "account" : page] || contexts.overview;
  const Icon = c.icon;
  return (
    <section
      className={`workspace-context ${compact ? "context-compact" : ""}`}
      data-context={page}
    >
      <div className="context-copy">
        <span className="context-label">
          <Icon size={16} aria-hidden="true" />
          {c.label}
        </span>
        <h2>{c.title}</h2>
        <p>{c.text}</p>
        <Link href={c.href}>
          {c.cta} <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      </div>
      {!compact && <EvidenceArt variant={page} />}
      <div className="context-steps">
        {c.steps.map((s) => (
          <span key={s}>{s}</span>
        ))}
      </div>
    </section>
  );
}
