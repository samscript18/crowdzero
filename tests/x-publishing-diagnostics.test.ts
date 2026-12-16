import test from "node:test";
import assert from "node:assert/strict";
import { xPublishingFailure } from "../src/lib/x-publishing-diagnostics";

test("publishing diagnostics distinguish the failed stage without exposing arbitrary errors", () => {
  assert.match(
    xPublishingFailure("X card render failed (401)"),
    /Report image loading failed.*401.*APP_URL/,
  );
  assert.match(
    xPublishingFailure("X media upload failed (403)"),
    /X image upload failed.*403.*permissions/,
  );
  assert.match(
    xPublishingFailure("X post failed (402)"),
    /X post creation failed.*402.*credits/,
  );
  assert.match(xPublishingFailure("X post failed (401)"), /Reconnect/);
  assert.match(
    xPublishingFailure("X post outcome is unknown after a transport failure"),
    /uncertain.*duplicate/,
  );
  assert.match(
    xPublishingFailure("X media is not ready; no post was attempted"),
    /No post was attempted/,
  );
  for (const error of [
    "secret-provider-token",
    "X post failed (403) secret-provider-token",
    new Error("mongodb://secret"),
  ])
    assert.doesNotMatch(xPublishingFailure(error), /secret|mongodb/);
});
