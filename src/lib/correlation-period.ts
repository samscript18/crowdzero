export const CORRELATION_PERIODS = [
  { days: 7, label: "1 week", minimum: 3 },
  { days: 14, label: "2 weeks", minimum: 5 },
  { days: 30, label: "1 month", minimum: 10 },
  { days: 90, label: "3 months", minimum: 30 },
  { days: 365, label: "1 year", minimum: 30 },
] as const;
export function correlationPeriod(value: string | undefined | null) {
  return (
    CORRELATION_PERIODS.find((period) => String(period.days) === value) ||
    CORRELATION_PERIODS[3]
  );
}
