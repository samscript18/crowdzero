type Environment = Record<string, string | undefined>;

export function jobSchedule(env: Environment) {
  const minutes = (name: string, fallback: number) => {
    const value = env[name]?.trim();
    if (!value) return fallback;
    const interval = Number(value);
    if (
      !/^\d+$/.test(value) ||
      ![1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 30, 60].includes(interval)
    )
      throw Error(`${name} must be a whole number of minutes that divides 60`);
    return interval;
  };
  const cron = (interval: number) =>
    interval === 60
      ? "0 * * * *"
      : interval === 1
        ? "* * * * *"
        : `*/${interval} * * * *`;
  const marketMinutes = minutes("INNGEST_MARKET_REFRESH_MINUTES", 5);
  const alertMinutes = minutes("INNGEST_ALERT_CHECK_MINUTES", 1);
  return {
    marketCron: cron(marketMinutes),
    alertCron: cron(alertMinutes),
    marketIntervalMs: marketMinutes * 60_000,
  };
}

export function syncIsDue(
  syncedAt: string | undefined,
  intervalMs: number,
  now = Date.now(),
) {
  const lastSync = Date.parse(syncedAt ?? "");
  return !Number.isFinite(lastSync) || now - lastSync >= intervalMs;
}
