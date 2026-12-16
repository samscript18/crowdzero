import test from "node:test";
import assert from "node:assert/strict";
import { createAdministrationHandler } from "../src/lib/administration-handler";
import type { adminAccess } from "../src/lib/user-access";
import type { Alert } from "../src/lib/types";
import type { publishXAlertForOperator } from "../src/lib/integrations";

function fixture() {
  const logs: Record<string, unknown>[] = [];
  const calls: unknown[] = [];
  let fail: string | false = false;
  const alerts = ["available", "sent", "uncertain", "suppressed"].map((id) => ({
    id,
    kind: "divergence",
    window: "7D",
    title: "BTC: traders disagree",
    summary: "A stored analysis.",
    at: new Date().toISOString(),
    loggedAt: new Date().toISOString(),
  })) as Alert[];
  alerts.push({ ...alerts[0], id: "old", loggedAt: "2000-01-01T00:00:00Z" });
  alerts.push({ ...alerts[0], id: "other-kind", kind: "increase" });
  const access = (async () => ({
    user: { id: "operator" },
    db: {
      collection: (name: string) => ({
        insertOne: async (record: Record<string, unknown>) => logs.push(record),
        find: () => ({
          toArray: async () =>
            name === "alertControls"
              ? [{ alertId: "suppressed", suppressed: true }]
              : [
                  { alertId: "sent", status: "sent" },
                  { alertId: "uncertain", status: "unknown" },
                ],
        }),
      }),
    },
    service: { $context: Promise.resolve({}) },
  })) as unknown as typeof adminAccess;
  const publish = (async (id, confirmation) => {
    calls.push({ id, confirmation });
    if (fail) throw Error(fail);
    return { status: "sent", postId: "1234567890" };
  }) as typeof publishXAlertForOperator;
  const handler = createAdministrationHandler(
    access,
    async () => alerts,
    publish,
  );
  return {
    logs,
    calls,
    fail: (reason = "private-provider-secret") => {
      fail = reason;
    },
    call: (body?: unknown, origin = "http://localhost:3000") =>
      handler(
        new Request("http://localhost:3000/api/administration/x-test", {
          method: body ? "POST" : "GET",
          headers: { origin, "content-type": "application/json" },
          ...(body ? { body: JSON.stringify(body) } : {}),
        }),
        { params: Promise.resolve({ section: "x-test" }) },
      ),
  };
}

test("single-post preview contains stored text and card without publishing", async () => {
  const f = fixture();
  const response = await f.call();
  assert.equal(response.status, 200);
  const { rows } = await response.json();
  assert.deepEqual(
    rows.map((row: { id: string }) => row.id),
    ["available"],
  );
  assert.match(rows[0].text, /BTC: traders disagree/);
  assert.equal(rows[0].card, "/api/cards/available");
  assert.equal(f.calls.length, 0);
  assert.equal(f.logs.length, 0);
});

test("single-post action requires same-origin confirmation and a recent stored analysis", async () => {
  const f = fixture();
  assert.equal((await f.call({ alertId: "available" })).status, 400);
  for (const alertId of ["missing", "old", "other-kind"])
    assert.equal(
      (await f.call({ alertId, confirm: "PUBLISH_ONE_X_POST" })).status,
      400,
    );
  assert.equal(
    (
      await f.call(
        { alertId: "available", confirm: "PUBLISH_ONE_X_POST" },
        "https://untrusted.example",
      )
    ).status,
    403,
  );
  assert.equal(f.calls.length, 0);
});

test("one explicit test returns a verified post link without enabling automatic publishing", async () => {
  const previous = process.env.PUBLISH_ALERTS;
  process.env.PUBLISH_ALERTS = "false";
  try {
    const f = fixture();
    const response = await f.call({
      alertId: "available",
      confirm: "PUBLISH_ONE_X_POST",
      actorId: "forged",
    });
    assert.equal(response.status, 200);
    assert.deepEqual(f.calls, [
      { id: "available", confirmation: { confirmed: true } },
    ]);
    assert.equal(
      (await response.json()).url,
      "https://x.com/i/status/1234567890",
    );
    assert.equal(process.env.PUBLISH_ALERTS, "false");
    assert.ok(f.logs.every((log) => log.actorId === "operator"));
    assert.deepEqual(
      f.logs.map((log) => log.state),
      ["requested", "completed"],
    );
  } finally {
    if (previous === undefined) delete process.env.PUBLISH_ALERTS;
    else process.env.PUBLISH_ALERTS = previous;
  }
});

test("uncertain test publication does not retry and never exposes provider secrets", async () => {
  const f = fixture();
  f.fail();
  const response = await f.call({
    alertId: "available",
    confirm: "PUBLISH_ONE_X_POST",
  });
  assert.equal(response.status, 503);
  assert.equal(f.calls.length, 1);
  assert.doesNotMatch(await response.text(), /private-provider-secret/);
  assert.equal(f.logs.at(-1)?.state, "failed-or-unverified");
});

test("test publication shows a recognized failure reason and records it in the audit log", async () => {
  const f = fixture();
  f.fail("X media upload failed (403)");
  const response = await f.call({
    alertId: "available",
    confirm: "PUBLISH_ONE_X_POST",
  });
  assert.equal(response.status, 503);
  assert.match(
    (await response.json()).error,
    /X image upload failed.*403.*permissions/,
  );
  assert.match(String(f.logs.at(-1)?.reason), /X image upload failed/);
  assert.equal(f.calls.length, 1);
});
