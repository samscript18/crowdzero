export const IMMEDIATE_ALERT_MAX_AGE_MS = 30 * 60_000;

/** Both the update and its detection must be recent; backfills aren't live alerts. */
export function isFreshMarketUpdate(
  at: string | Date | undefined,
  detectedAt: string | Date | undefined,
  now = Date.now(),
) {
  return [at ?? detectedAt, detectedAt].every((value) => {
    const timestamp = value ? new Date(value).getTime() : NaN;
    return (
      Number.isFinite(timestamp) &&
      now - timestamp <= IMMEDIATE_ALERT_MAX_AGE_MS &&
      timestamp <= now + 60_000
    );
  });
}
