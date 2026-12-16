import { configureTelegramMenu } from "../src/lib/telegram-menu";
import { requireCentaurPermission } from "../src/lib/centaur-permission";
import { connectionStatus } from "../src/lib/connection-status";
const status = connectionStatus(),
  apply = process.argv.includes("--apply"),
  service = process.argv.find((a) => a.startsWith("--service="))?.split("=")[1];
if (!service || !["centaur", "telegram"].includes(service)) {
  console.error(
    "Select --service=centaur or --service=telegram. Preview is the default; --apply registers.",
  );
  process.exit(1);
}
if (!status.webhooks.publicHttpsUrl) {
  console.error(
    "Registration requires a public HTTPS APP_URL. Local development is supported without registering external webhooks.",
  );
  process.exit(1);
}
const url = `${process.env.APP_URL!.replace(/\/$/, "")}/api/webhooks/${service}`;
if (!apply) {
  console.log(
    JSON.stringify(
      {
        service,
        url,
        mode: "preview",
        note:
          service === "centaur"
            ? "Existing matching endpoints are reused. A new signing secret is written once to an ignored local file."
            : "Uses TELEGRAM_WEBHOOK_SECRET; pending updates are retained.",
      },
      null,
      2,
    ),
  );
  process.exit(0);
}
try {
  if (service === "telegram") {
    if (!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_WEBHOOK_SECRET)
      throw new Error("Configure Telegram token and webhook secret");
    const r = await fetch(
      `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/setWebhook`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          url,
          secret_token: process.env.TELEGRAM_WEBHOOK_SECRET,
          allowed_updates: ["message"],
          drop_pending_updates: false,
        }),
        signal: AbortSignal.timeout(20000),
      },
    );
    if (!r.ok || !(await r.json()).ok)
      throw new Error("Telegram registration rejected");
    await configureTelegramMenu(process.env.TELEGRAM_BOT_TOKEN);
    console.log("Telegram webhook and command menu registered");
  } else {
    if (!process.env.CENTAUR_API_KEY)
      throw new Error("Configure CENTAUR_API_KEY");
    const headers = {
      "x-api-key": process.env.CENTAUR_API_KEY,
      "content-type": "application/json",
    };
    requireCentaurPermission("ingest");
    const list = await fetch("https://api.centaur.io/v2/webhooks", {
      headers,
      signal: AbortSignal.timeout(20000),
    });
    if (!list.ok)
      throw new Error("Centaur webhook management scope is required");
    const body = await list.json(),
      rows = body.data?.results ?? body.data?.endpoints;
    if (!Array.isArray(rows))
      throw new Error(
        "Unexpected Centaur webhook list response; no endpoint was created",
      );
    if (rows.some((r: { url: string }) => r.url === url)) {
      console.log(
        "A matching Centaur endpoint already exists. Confirm its signing secret in .env.local.",
      );
      process.exit(0);
    }
    requireCentaurPermission("ingest");
    const r = await fetch("https://api.centaur.io/v2/webhooks", {
      method: "POST",
      headers,
      body: JSON.stringify({
        url,
        eventTypes: [
          "trade_event.created",
          "trade_event.price_finalized",
          "trade_event.deleted",
          "thesis.created",
          "thesis.ended",
        ],
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok) throw new Error(`Centaur registration rejected (${r.status})`);
    const created = (await r.json()).data;
    if (!created?.secret)
      throw new Error(
        "No signing secret returned; inspect Centaur endpoint settings",
      );
    const { mkdir, writeFile } = await import("node:fs/promises");
    await mkdir("data", { recursive: true });
    const secretPath = `data/centaur-webhook-secret-${String(created.id ?? Date.now()).replace(/[^a-zA-Z0-9-]/g, "")}.env`;
    await writeFile(secretPath, `CENTAUR_WEBHOOK_SECRET=${created.secret}\n`, {
      mode: 0o600,
      flag: "wx",
    });
    console.log(
      `Endpoint registered. Add the secret from ${secretPath} to .env.local; it was not printed.`,
    );
  }
} catch {
  console.error(
    "Webhook registration failed. Inspect provider settings and credential scopes; no secret was printed.",
  );
  process.exitCode = 1;
}
