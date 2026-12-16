import test from "node:test";
import assert from "node:assert/strict";
import { correlations } from "../src/lib/themes";
import { correlationPeriod } from "../src/lib/correlation-period";
const now = Date.parse("2026-12-16T00:00:00Z"),
  day = 86400000;
function history(count: number) {
  return Array.from({ length: count }, (_, i) =>
    [1, 2].map((assetId) => ({
      assetId,
      date: new Date(now - (count - i) * day).toISOString().slice(0, 10),
      close: 100 + assetId * (i * i + i + 1),
    })),
  ).flat();
}
test("correlation range limits observations and preserves default sample requirement", () => {
  const prices = history(380);
  const week = correlations(prices, now, correlationPeriod("7"));
  const fortnight = correlations(prices, now, correlationPeriod("14"));
  const year = correlations(prices, now, correlationPeriod("365"));
  assert.equal(week.length, 1);
  assert.equal(week[0].samples, 7);
  assert.equal(fortnight[0].samples, 14);
  assert.equal(year[0].samples, 365);
  assert.equal(correlations(history(8), now).length, 0);
  assert.equal(correlations(history(3), now, correlationPeriod("7")).length, 0);
  assert.equal(correlationPeriod("invalid").days, 90);
});
test("different trading intervals are not paired as daily returns", () => {
  const prices = history(20).filter(
    (p) => p.assetId === 1 || new Date(p.date).getUTCDay() !== 0,
  );
  const result = correlations(prices, now, correlationPeriod("14"));
  assert.ok(result[0].samples < 14);
});
