/** Only describe known errors; never expose raw provider responses or credentials. */
export function xPublishingFailure(error: unknown) {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";
  const http = message.match(
    /^X (card render failed|media upload failed|post failed) \((\d{3})\)$/,
  );
  if (http) {
    const [, stage, status] = http;
    const step =
      stage === "card render failed"
        ? "Report image loading"
        : stage === "media upload failed"
          ? "X image upload"
          : "X post creation";
    const advice =
      stage === "card render failed"
        ? "Check that APP_URL points to the public production domain and the report image is reachable without Vercel login."
        : status === "401"
          ? "Reconnect the platform X account."
          : status === "403"
            ? "Check the X app’s write/media permissions and account access."
            : status === "402"
              ? "Check the X developer project's available credits or API access."
              : "Check the publishing connection and provider logs.";
    return `${step} failed (HTTP ${status}). ${advice}`;
  }
  if (
    /^Connect the verified platform X account before publishing$|^Reconnect the platform X account$/.test(
      message,
    )
  )
    return "Reconnect the platform X account before publishing.";
  if (message === "X media is not ready; no post was attempted")
    return "X has not finished processing the image. No post was attempted.";
  if (
    /^X post outcome is (unknown|ambiguous)|^X accepted request without returning a post ID|^X result persistence failed/.test(
      message,
    )
  )
    return "The post outcome is uncertain. Check the X account before retrying; sending again could create a duplicate.";
  if (message === "Alert delivery is suppressed")
    return "This analysis is suppressed. Review its alert controls before publishing.";
  return "No new post was confirmed. Check this analysis’s saved X delivery status before retrying.";
}
