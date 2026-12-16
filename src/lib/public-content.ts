export const engines = [
  {
    slug: "reputation",
    summary:
      "A trader’s score compares past calls with the crowd at the time. Check the number of calls and the quality of the record alongside the score.",
    title: "Who should I listen to?",
    name: "Trader scores",
    workspace: "traders",
    description: "See a trader’s track record before you follow them.",
    paragraphs: [
      "Reputation measures squared-error advantage against crowd positioning at entry. The score starts at 50, is bounded to 0–100 and uses a 90-day age half-life. It is not a probability of winning.",
      "Retrospective calls receive quarter weight. Assumed or generated opening calls do not score. Verified requires a score of at least 80 and at least 25 qualifying calls. Inspect the sample and integrity evidence alongside the score.",
      "Historical tests reconstruct scores using outcomes mature before the next call. Asset specialist scores can replace global scores when enough qualifying evidence exists. Source corrections and incomplete history can affect reconstruction.",
    ],
  },
  {
    slug: "consensus",
    summary:
      "See how many traders favor each direction. Then compare a view where traders with stronger track records have more influence.",
    title: "What are proven traders betting on?",
    name: "Market views",
    workspace: "consensus",
    description:
      "Compare what the crowd thinks with what higher-scoring traders think.",
    paragraphs: [
      "Compare raw positioning, Centaur smart-group long share and reputation-weighted positioning. CROWDZERO weights distinct traders continuously by reputation, using a qualifying same-asset specialist score where available.",
      "Hedged traders contribute half to each direction. Smart-group long share is derived from counts; net positioning is a separate measure. Consensus shares describe beliefs, not calibrated probabilities.",
      "A divergence highlights disagreement for investigation. It does not establish a profitable entry or guarantee future returns. Read both sides and the supporting theses.",
    ],
  },
  {
    slug: "exposure",
    summary:
      "Assets with different names can react to the same market forces. See the themes that connect them. Position counts are not the value of your investments.",
    title: "What risk am I missing?",
    name: "Shared risks",
    workspace: "exposure",
    description: "See when different assets share the same risks.",
    paragraphs: [
      "Theme classifications connect positions with shared economic drivers. Following several traders can still produce concentrated exposure to a single theme. Unknown classifications remain visible.",
      "Exposure uses counts of positions. These are not capital weights, dollar exposure, leverage or your personal holdings. Trader position sizes and actual user fills are not established by public posts.",
      "Measured correlations use aligned daily return intervals and require at least 30 common observations. Without a configured price feed, measured correlations remain unavailable. Correlation is historical and can change.",
    ],
  },
  {
    slug: "proof",
    summary:
      "Review what happened after earlier calls and alerts. Losses and missing results stay visible. Past performance does not guarantee future returns.",
    title: "Has this actually worked before?",
    name: "Past results",
    workspace: "proof",
    description: "Review past results, including losses and gaps in the data.",
    paragraphs: [
      "Next-call tests use point-in-time reputation. Reconstructed divergence tests replay historical live-entry events against direction-adjusted fixed-window returns, with at most one qualifying sample per asset per day.",
      "Historical Centaur baseline comparisons require preserved snapshots and price marks. A current baseline cannot establish historical performance. Sample sizes, Wilson confidence intervals and missing outcomes must accompany results.",
      "Reconstructed history is weaker evidence than a captured forward record. Returns exclude fees, funding, leverage and sizing. No general claim of market outperformance follows from these tests.",
    ],
  },
  {
    slug: "intelligence",
    summary:
      "Read updates about changes in trader positions and market views. Each report links back to the records behind it.",
    title: "Which changes deserve attention?",
    name: "Market updates",
    workspace: "reports",
    description: "Catch up on market changes and see the details behind them.",
    paragraphs: [
      "Findings cover consensus divergence, consensus shifts, shared theme crowding, highly rated trader adds and reversals, and ended theses backed by Verified traders. Each finding carries evidence identifiers.",
      "Reports preserve context and link back to the underlying traders and assets. Downloadable cards support evidence review. Delivery requires explicit configuration and permission for the intended distribution.",
      "Telegram and X publication are separate integrations. Automatic external publishing is disabled by default. The elizaOS and Virtuals GAME adapters require integration in the consuming project and do not imply hosted-platform verification.",
    ],
  },
];
export type PublicArticle = {
  title: string;
  intro: string;
  sections: { title: string; text: string }[];
};
export const workflow = [
  "Collect trading records",
  "Put past calls in order",
  "Score trader track records",
  "Compare trader opinions",
  "Find shared risks",
  "Check past results",
  "Share permitted updates",
];
export const articles: Record<string, PublicArticle> = {
  about: {
    title: "Know more before you follow.",
    intro:
      "CROWDZERO helps you understand trader records, market opinions and shared risks.",
    sections: [
      {
        title: "Our mission",
        text: "Help people investigate who beats the crowd, what credible traders believe and where apparently different positions share risk. Transparent methods make evidence easier to challenge.",
      },
      {
        title: "Our philosophy",
        text: "Follower counts do not measure skill. Raw win rates omit the difficulty of a call. Every score needs context, every signal needs a record and every result needs its limitations.",
      },
    ],
  },
  features: {
    title: "Five tools. A clearer market picture.",
    intro:
      "Review trader records, compare positions, spot shared risks and check past results.",
    sections: engines.map((e) => ({
      title: e.name,
      text: e.paragraphs.join(" "),
    })),
  },
  "how-it-works": {
    title: "How your market view comes together.",
    intro:
      "We bring trading records together, check past calls and show you where traders agree or disagree.",
    sections: workflow.map((title, i) => ({
      title,
      text: [
        "Centaur supplies trader, asset, position and event data. Storage and redistribution depend on source permissions. Coverage records identify partial selections.",
        "Entry histories and mature outcomes establish the available evidence. Retrieved history can be left-censored and later source corrections can change it.",
        "Crowd-relative advantage, age decay and integrity weighting produce bounded reputation scores. Sample sizes remain essential.",
        "Distinct traders contribute weighted beliefs. Specialist evidence can override global reputation when qualified.",
        "Themes reveal shared drivers; measured correlations require sufficient aligned market data. All exposure units are position counts.",
        "Point-in-time tests, calibration and confidence intervals show the limits of historical evidence. Failed signals remain visible.",
        "Reports include source identifiers. External delivery is configured separately and gated by permission and explicit publishing controls.",
      ][i],
    })),
  },
  methodology: {
    title: "How we calculate the scores.",
    intro:
      "Learn what goes into each score and where the data has limits. These methods are not an independent audit of Credence.",
    sections: engines.map((e) => ({
      title: e.name,
      text: e.paragraphs.join(" "),
    })),
  },
  integrations: {
    title: "Connect the tools you already use.",
    intro: "Use the existing REST API, MCP server and agent adapters.",
    sections: [
      {
        title: "REST and MCP",
        text: "REST endpoints live under /api/v1. MCP Streamable HTTP is available at /api/mcp. The standard MCP SDK supports initialization and tool discovery. Source data permissions apply to every interface.",
      },
      {
        title: "Agent adapters",
        text: "elizaOS and Virtuals GAME integration templates are available in the repository. Local SDK compatibility does not establish verification on hosted platforms.",
      },
      {
        title: "Telegram and X",
        text: "Telegram bot commands support score, consensus and subscriptions. Public channel and X delivery require operator configuration. Automatic publication is disabled unless explicitly enabled; signing in with X must remain independent of publishing.",
      },
    ],
  },
  developers: {
    title: "Build with CROWDZERO data.",
    intro:
      "Use our API and agent tools to bring market research into your own app.",
    sections: [
      {
        title: "Read the REST API",
        text: "GET /api/v1/status provides service status. Analytical routes include /traders, /consensus, /exposure, /proof and /reports beneath /api/v1. Window values are 1D, 7D and 30D. Never pass personal authentication tokens to public data endpoints.",
      },
      {
        title: "Use MCP tools",
        text: "Connect your client to /api/mcp or run npm run mcp for stdio. Tools include get_trader_score, get_consensus, check_exposure and get_signal_record.",
      },
      {
        title: "Integration boundaries",
        text: "Agent adapters belong in the consuming agent project. Market enrichment requires reviewed instrument mappings and provider credentials. Public redistribution remains subject to Centaur permission.",
      },
    ],
  },
  docs: {
    title: "Documentation",
    intro:
      "Start with the interface you need, then inspect the evidence and deployment boundaries.",
    sections: [
      {
        title: "Quick start",
        text: "Run npm ci, configure an existing .env.local without overwriting credentials, then npm run dev. MongoDB is required in production. Obtain the permitted Centaur storage scope before running sync.",
      },
      {
        title: "API example",
        text: "Use GET /api/v1/traders?window=7D for trader intelligence and GET /api/v1/consensus for positioning. Read the repository docs/api.md for schemas, bounds and error behavior.",
      },
      {
        title: "Operations",
        text: "The persistent Node worker reconciles webhooks and snapshots separately from Vercel web functions. docs/deployment.md and docs/integration-setup.md document configuration. docs/centaur-data-permission.md describes source permission gates.",
      },
    ],
  },
  faq: {
    title: "Your questions, answered.",
    intro: "Get to know the platform, the scores and the limits of the data.",
    sections: [
      {
        title: "Does CROWDZERO execute trades?",
        text: "No. It provides analytical evidence about public trader positions, collective beliefs and historical signals. It does not establish actual fills or manage your portfolio.",
      },
      {
        title: "What does Verified mean?",
        text: "A reputation score of at least 80 with at least 25 qualifying calls under the current methodology. It is a data threshold, not an endorsement or guarantee.",
      },
      {
        title: "Where does data come from?",
        text: "Centaur supplies social trading data. Optional market feeds enrich price history and correlations. Freshness depends on successful synchronization and coverage; inspect workspace source status.",
      },
      {
        title: "Do signals guarantee returns?",
        text: "No. Put past calls in orders have limitations and fixed-window returns exclude trading costs, funding, leverage and sizing.",
      },
      {
        title: "Can I use the developer interfaces?",
        text: "REST and MCP interfaces already exist. Intended storage, use and redistribution must satisfy source permissions. Agent adapters require consumer-side setup.",
      },
      {
        title: "How are subscriptions stored?",
        text: "Signed-in users store follows, watchlists, saved reports and alert preferences in MongoDB. Telegram bot subscriptions and verified account associations are stored separately. Account export and deletion are available from account settings.",
      },
    ],
  },
  contact: {
    title: "Contact and support",
    intro:
      "Use the configured support channel for product questions and privacy requests.",
    sections: [
      {
        title: "Include useful context",
        text: "Describe the page, the action and the time the issue occurred. Include report identifiers where relevant. Never send passwords, session cookies, OAuth tokens or provider secrets.",
      },
      {
        title: "Source and security questions",
        text: "Source permissions, data corrections and vulnerability reports should be directed to the operator through the configured support email. No delivery is claimed until a real contact channel is configured.",
      },
    ],
  },
};

export const legalVersion = "2026-12-16";
const legalCommon = [
  {
    title: "Document status and operator",
    text: "Version 2026-12-16. Effective and last updated 16 December 2026. This document is a draft requiring operator and qualified legal review before public launch. The operator must supply its legal identity, jurisdiction, address and a monitored contact channel before accepting registrations.",
  },
];
Object.assign(articles, {
  privacy: {
    title: "Privacy Policy",
    intro: "How application and account information is handled.",
    sections: [
      ...legalCommon,
      {
        title: "Information and purposes",
        text: "The analytics service processes Centaur trader, position, thesis and event data and optional market enrichment. Existing browser follow preferences are stored locally on your device. Telegram subscriptions are stored separately in MongoDB. Account, session, provider identity, preferences and security records must be processed only when their corresponding account functionality is enabled.",
      },
      {
        title: "Providers and disclosure",
        text: "MongoDB hosts persisted data. A configured hosting provider serves the application. Centaur supplies source data; optional market providers enrich prices. Google, X and Brevo receive information only when the corresponding identity or email functionality is enabled. Provider arrangements and international transfer terms require operator review.",
      },
      {
        title: "Retention and rights",
        text: "Shared analytical records are separate from personal subscriptions. Contact the operator to request access, correction or deletion of personal information, subject to applicable rights and lawful retention. Exact retention periods and the operating jurisdiction must be established before launch. Never submit secrets in a privacy request.",
      },
      {
        title: "Security and children",
        text: "Access controls, validation and protected webhook processing reduce unauthorized access. No service can promise absolute security. This product concerns financial analysis and is not directed to children. The operator must confirm the applicable minimum age and legal basis before launch.",
      },
    ],
  },
  terms: {
    title: "Terms of Service",
    intro: "Conditions for using CROWDZERO and interpreting its analytics.",
    sections: [
      ...legalCommon,
      {
        title: "Service and eligibility",
        text: "CROWDZERO offers analytical information about social trading. It does not execute trades, manage assets or provide personalized financial advice. Users must meet the age and capacity requirements applicable in their jurisdiction.",
      },
      {
        title: "Acceptable use",
        text: "Do not attack the service, circumvent controls, abuse APIs, impersonate others, access private records or redistribute restricted source data without permission. API availability does not grant an unrestricted license to underlying data.",
      },
      {
        title: "Accounts and suspension",
        text: "Keep account credentials secure and use accurate registration information. The operator may restrict abusive access under applicable law. Personal account deletion must not remove shared analytical evidence.",
      },
      {
        title: "Evidence and liability",
        text: "Source records can be incomplete or corrected. Historical returns exclude important trading costs and do not guarantee future results. Service availability and accuracy cannot be guaranteed. Applicable liability limitations, dispute procedures and governing law require qualified legal review; no mandatory consumer rights are waived by this draft.",
      },
    ],
  },
  disclaimer: {
    title: "Financial Disclaimer",
    intro: "Analytical evidence is not a guarantee or a recommendation.",
    sections: [
      ...legalCommon,
      {
        title: "No investment advice",
        text: "CROWDZERO does not provide personalized investment, tax or legal advice. Scores, consensus, reports and Verified labels are analytical classifications. They do not endorse a trader, asset or transaction.",
      },
      {
        title: "Risk and historical evidence",
        text: "Trading can result in substantial losses. Reconstructed histories are affected by source coverage, corrections and hindsight. Fixed-window outcomes exclude fees, funding, leverage, sizing and actual execution. Past performance does not establish future returns.",
      },
    ],
  },
  cookies: {
    title: "Cookie Policy",
    intro: "Storage used to operate the service.",
    sections: [
      ...legalCommon,
      {
        title: "Current browser storage",
        text: "The existing workspace stores browser follow selections and display preferences locally. Account sessions, when enabled, require essential HTTP-only authentication cookies. These support sign-in and security rather than advertising.",
      },
      {
        title: "Optional technologies",
        text: "No optional analytics or advertising cookies should be enabled without an applicable consent mechanism. The operator must audit deployed third-party scripts and update this inventory before launch. Browser controls can clear local storage and cookies; clearing them can remove preferences or end sessions.",
      },
    ],
  },
  "risk-disclosure": {
    title: "Risk Disclosure",
    intro: "Understand what the evidence cannot measure.",
    sections: [
      ...legalCommon,
      {
        title: "Market and concentration risk",
        text: "Crypto, stocks, indices, commodities and foreign exchange carry market, liquidity and execution risk. Apparently different instruments can share economic drivers. Historical correlation can break down.",
      },
      {
        title: "Measurement risk",
        text: "Exposure is measured in counts of positions rather than portfolio weights. Public calls do not establish fills. Reputation is bounded analytical evidence rather than a probability of success. Small samples and incomplete history can mislead.",
      },
    ],
  },
  "data-sources": {
    title: "Data Sources and Transparency",
    intro: "Source coverage and permission are part of the product.",
    sections: [
      ...legalCommon,
      {
        title: "Centaur and enrichment",
        text: "Centaur provides social trading records. Optional Twelve Data or reviewed external feeds provide price history; theme mappings may be curated or supplied externally. Unknown classifications and unavailable correlations remain labeled.",
      },
      {
        title: "Storage and redistribution",
        text: "Written confirmation of permitted Centaur storage and distribution scope is required before ingestion and public release. Authentication alone grants no data redistribution rights. Current source coverage and synchronization diagnostics appear in the workspace settings.",
      },
    ],
  },
  security: {
    title: "Security",
    intro:
      "Report vulnerabilities privately through the configured support channel.",
    sections: [
      ...legalCommon,
      {
        title: "Implemented controls",
        text: "The existing application validates public API inputs, checks administrative bearer credentials, verifies webhook signatures or secrets and handles duplicate delivery records. Production persistence requires MongoDB. Secrets must remain outside source control.",
      },
      {
        title: "Responsible disclosure",
        text: "Send a concise reproduction and affected route to the configured support email. Avoid accessing unrelated user information or disrupting service. Do not include live tokens or sensitive records. No certification or independent security audit is claimed.",
      },
    ],
  },
});

articles["privacy-policy"] = articles.privacy;
articles["terms-of-service"] = articles.terms;
articles["cookie-policy"] = articles.cookies;
articles["acceptable-use"] = {
  title: "Acceptable Use Policy",
  intro: "Use the evidence responsibly and respect access boundaries.",
  sections: [
    ...legalCommon,
    {
      title: "Access and automation",
      text: "Do not bypass authentication, rate limits or source permission gates. Automated clients must use documented REST and MCP interfaces within configured limits. API availability does not authorize unrestricted scraping or redistribution.",
    },
    {
      title: "Credentials and security",
      text: "Do not share or misuse credentials, impersonate another user, test destructive payloads, exfiltrate private information or interfere with webhook and publishing controls.",
    },
    {
      title: "Redistribution and representation",
      text: "Obtain required source permissions before redistribution. Do not present reconstructed results as captured forward results, position counts as capital weights, or analytical classifications as guaranteed investment performance. Abuse can result in access restriction subject to applicable law.",
    },
  ],
};

articles["privacy-policy"].sections.push({
  title: "Nigeria and applicable privacy rights",
  text: "Before launch, the operator must document the lawful basis for each processing purpose, assess international transfers and implement applicable access, correction, objection and deletion procedures under the Nigeria Data Protection Act 2023 and other applicable laws. No claim of statutory compliance is made by this draft. Qualified review must establish the operator’s obligations and a monitored rights-request channel.",
});

articles.disclaimer.sections.push({
  title: "Data and execution limits",
  text: "Fixed-window returns are not realized profit or loss. Position counts are not capital-weighted exposure. Data can be delayed, incomplete or corrected. Users remain responsible for their decisions and for obtaining appropriate professional advice.",
});
articles["privacy-policy"].sections.push({
  title: "Account and technical records",
  text: "Accounts store name, available verified email, original provider identity, sessions, terms acceptance, private follows, watchlists, saved reports, alert preferences and Telegram associations. Google and X identity tokens are separate from operator publishing credentials. Essential cookies support sessions and OAuth state. Sessions expire after seven days, verification records after their configured validity and Telegram linking tokens after ten minutes. Personal data export and deletion are available in account settings. Operator audit records and lawful security retention require an approved retention schedule before launch.",
});
