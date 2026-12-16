# Workspace corrections — 16 December 2026

Compared the dashboard with `699050a^` (`20ef67d`). Extracted its existing sidebar, header, content container and panel primitives into the shared dashboard layout. Kept the original analytical widgets, charts, typography, theme tokens and responsive breakpoints. Personal routes, loading and error views now use that layout. Marketing, authentication, legal and administration remain separate.

Removed the appended personal navigation card. Added the six personal destinations to the sidebar, account identity/settings/logout to the header, unread notification counts, and a personal findings filter within the existing intelligence desk. Authentication preserves safe local destinations through login, signup, OAuth callbacks and pending terms acceptance. Forms and account controls use workspace styling.

Unavailable or restricted analytics render dashes rather than fabricated zeros. State classification distinguishes unavailable databases, pending ingestion, completed empty datasets, insufficient historical evidence and evaluated zero results. Private database failures return sanitized 503 responses. Source diagnostics no longer show browser-local follows or expose a competing administration form.

The configured MongoDB connection failed inside the execution sandbox with `ECONNREFUSED` on `querySrv`. The same configured connection successfully completed a ping outside the sandbox and found sync metadata. No credentials or environment files were changed. No database replacement was warranted. Authenticated browser checks used a disposable MongoDB database on localhost:27028, with external delivery disabled and fixture accounts cleaned up.

Validation: 69 unit/integration tests passed; TypeScript and webpack production build passed. Six focused browser regressions passed using installed Chrome, covering all workspace routes, guests, authenticated private routes, account profile updates, notification read counts, logout, intended destinations, restricted data, and mobile widths 320/390 plus desktop 1440. Desktop/mobile screenshots were visually inspected. Both theme controls and persistence were exercised. Cached Playwright Chromium lacked framework files; installed Chrome completed verification.

Current configuration has no Centaur distribution/ingestion grant. Live analytical and personal evidence cannot be inspected without that permission; the gates remain intact. No live ingestion, external email, publishing or provider consent was invoked.
