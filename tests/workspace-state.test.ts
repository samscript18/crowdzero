import test from "node:test";
import assert from "node:assert/strict";
import { workspaceDataState } from "../src/lib/workspace-state";
import { emptyRaw, type Analysis } from "../src/lib/types";
import { CentaurPermissionError } from "../src/lib/centaur-permission";
import { createUserHandler } from "../src/lib/user-handler";
import type { userAccess } from "../src/lib/user-access";
const analysis = (): Analysis => ({
  raw: emptyRaw(),
  window: "7D",
  reputations: [],
  consensus: [],
  exposure: [],
  correlations: [],
  findings: [],
  proof: [],
  calibration: [],
  alerts: [],
  snapshots: [],
});
test("unavailable and restricted analytics never become measured zero results", () => {
  const a = analysis();
  for (const error of [
    Object.assign(new Error(), { name: "MongoServerSelectionError" }),
    Object.assign(new Error(), { code: "ECONNREFUSED" }),
    new Error("Other source failure"),
  ]) {
    const state = workspaceDataState(a, error);
    assert.equal(state.kind, "unavailable");
    assert.equal(state.measured, false);
  }
  const state = workspaceDataState(a, new CentaurPermissionError("distribute"));
  assert.equal(state.kind, "restricted");
  assert.equal(state.measured, false);
});
test("completed ingestion distinguishes empty, insufficient history and genuine zero", () => {
  const a = analysis();
  assert.equal(workspaceDataState(a).kind, "pending");
  assert.equal(workspaceDataState(a).measured, false);
  a.raw.syncedAt = "2026-12-16T00:00:00Z";
  assert.equal(workspaceDataState(a).kind, "empty");
  assert.equal(workspaceDataState(a).measured, true);
  a.raw.traders = [{ id: 1 }] as Analysis["raw"]["traders"];
  assert.equal(workspaceDataState(a).kind, "insufficient");
  a.reputations = [{ calls: 3 }] as Analysis["reputations"];
  assert.equal(workspaceDataState(a).kind, "zero");
  assert.equal(workspaceDataState(a).measured, true);
  a.findings = [{ id: "fixture" }] as Analysis["findings"];
  assert.equal(workspaceDataState(a).kind, "ready");
});
test("private database failures are sanitized as unavailable responses", async () => {
  const access = (async () => {
    throw Object.assign(new Error("secret-host-and-credentials"), {
      name: "MongoNetworkError",
    });
  }) as typeof userAccess;
  const response = await createUserHandler(access)(
    new Request("http://localhost/api/user/profile"),
    { params: Promise.resolve({ resource: "profile" }) },
  );
  assert.equal(response.status, 503);
  assert.match(response.headers.get("cache-control") || "", /no-store/);
  assert.deepEqual(await response.json(), {
    error: "Account data is temporarily unavailable",
  });
});
