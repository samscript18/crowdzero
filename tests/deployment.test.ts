import test from "node:test";
import assert from "node:assert/strict";
import { environmentIssues } from "../src/lib/env-validation";
import { GET as health } from "../src/app/api/health/route";
test("deployment validation rejects production local-test overrides and incomplete publishing configurations", () => {
  const issues = environmentIssues(
    {
      CENTAUR_LOCAL_TESTING: "true",
      CENTAUR_ALLOWED_OPERATIONS: "ingest,unknown",
      X_PUBLISH_AUTH_MODE: "oauth1",
    },
    true,
  );
  assert.ok(
    issues.includes("CENTAUR_LOCAL_TESTING is forbidden in production"),
  );
  assert.ok(issues.includes("Missing CENTAUR_DATA_PERMISSION_REFERENCE"));
  assert.ok(issues.includes("Missing X_PUBLISH_ACCESS_TOKEN_SECRET"));
  assert.ok(issues.some((s) => s.includes("unsupported scope")));
  assert.doesNotMatch(issues.join(" "), /credential-value/);
});
test("health liveness is available without secrets and unconfigured readiness is sanitized", async () => {
  assert.deepEqual(
    await (await health(new Request("http://localhost/api/health"))).json(),
    { status: "ok" },
  );
  const response = await health(
    new Request("http://localhost/api/health?ready=1"),
  );
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { status: "not_ready" });
  assert.equal(response.headers.get("cache-control"), "no-store");
});
