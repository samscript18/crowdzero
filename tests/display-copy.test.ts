import test from "node:test";
import assert from "node:assert/strict";
import {
  readableSummary,
  positionLabel,
  findingLabel,
} from "../src/lib/display-copy";
test("legacy saved trading summaries explain score and direction without source IDs", () => {
  assert.equal(
    readableSummary("Score 100.0 · short · source event #1510823."),
    "This trader has a score of 100 out of 100. This position benefits if the price falls.",
  );
  assert.match(
    readableSummary("Score 82.5 · long · source event #12."),
    /82.5 out of 100.*price rises/,
  );
  assert.equal(readableSummary("Original source text"), "Original source text");
  assert.equal(positionLabel("short"), "Short (price falling)");
  assert.equal(findingLabel("consensus-break"), "Market views changed");
});
