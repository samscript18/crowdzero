import { findingLabel, readableSummary } from "./display-copy";
import { IMMEDIATE_ALERT_MAX_AGE_MS } from "./alert-freshness";
export const escapeTelegramHtml = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
export function formatTelegramAlert({
  kind,
  title,
  summary,
  href,
  at,
  detectedAt,
  sentAt,
}: {
  kind: string;
  title: string;
  summary: string;
  href: string;
  at?: string | Date;
  detectedAt?: string | Date;
  sentAt?: string | Date;
}) {
  let url: URL | null = null;
  try {
    const base = new URL(process.env.APP_URL || "http://localhost:3000");
    const candidate = new URL(href, base);
    if (
      candidate.origin === base.origin &&
      ["http:", "https:"].includes(candidate.protocol) &&
      !candidate.username &&
      !candidate.password
    )
      url = candidate;
  } catch {}
  const local =
    url && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  const formatTime = (value?: string | Date) => {
    const date = value ? new Date(value) : null;
    return date && Number.isFinite(date.getTime())
      ? date.toLocaleString("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
          timeZone: "UTC",
        }) + " UTC"
      : null;
  };
  const timestamp = formatTime(at),
    detected = formatTime(detectedAt),
    sent = formatTime(sentAt);
  const earlier =
    at &&
    sentAt &&
    new Date(sentAt).getTime() - new Date(at).getTime() >
      IMMEDIATE_ALERT_MAX_AGE_MS;
  const label =
    kind === "reputation" ? "View trader profile" : "View full report";
  const text = [
    `<b>CROWDZERO · ${escapeTelegramHtml(findingLabel(kind))}</b>`,
    `<b>${escapeTelegramHtml(title.slice(0, 240))}</b>`,
    escapeTelegramHtml(readableSummary(summary).slice(0, 1800)),
    ...(earlier ? ["<i>Earlier update, delivered later.</i>"] : []),
    ...(timestamp
      ? [`<i>Update time: ${escapeTelegramHtml(timestamp)}</i>`]
      : []),
    ...(detected ? [`<i>Detected: ${escapeTelegramHtml(detected)}</i>`] : []),
    ...(sent ? [`<i>Sent: ${escapeTelegramHtml(sent)}</i>`] : []),
    ...(url
      ? [
          `<a href="${escapeTelegramHtml(url.toString())}">${label}</a>${local ? "\n<i>Local preview: this link only opens on the computer running CROWDZERO.</i>" : ""}`,
        ]
      : []),
    "<i>Market analysis only. Not a trade recommendation.</i>",
  ]
    .filter(Boolean)
    .join("\n\n");
  return {
    text,
    replyMarkup:
      url && !local
        ? { inline_keyboard: [[{ text: label, url: url.toString() }]] }
        : undefined,
  };
}
