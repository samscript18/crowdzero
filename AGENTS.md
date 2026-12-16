<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Account and workspace changes

Analytics live under `/dashboard`; source diagnostics are `/dashboard/source-status` and personal account settings are `/dashboard/settings` (also `/dashboard/account`). Preserve legacy redirects and existing REST/MCP/card/webhook contracts. Private APIs must derive ownership from the verified session and reload role/suspension state. Never add personal collections to public analytics responses.

Use isolated auth transports and handler fixtures for tests. Keep OAuth login credentials separate from publishing credentials. Public and personal external delivery gates must remain disabled unless deliberately authorized. `npm run build -- --webpack` is the supported build fallback where local Turbopack worker sockets are denied. See docs/accounts.md for verification boundaries and exact configuration.
