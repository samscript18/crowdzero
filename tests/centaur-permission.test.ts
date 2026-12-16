import { POST as bearerSync } from "../src/app/api/admin/sync/route";
import { GET as cron } from "../src/app/api/cron/route";
import test from "node:test";
import assert from "node:assert/strict";
import {
  centaurPermission,
  withCentaurRequest,
} from "../src/lib/centaur-permission";
import { centaur } from "../src/lib/centaur";
import { analyze, syncData } from "../src/lib/service";
import { claimWebhook, saveMarketPrices } from "../src/lib/store";
import { materialize } from "../src/lib/materialized";
import { runTool, publishXAlertForOperator } from "../src/lib/integrations";
import { publishXPost } from "../src/lib/x-api";
import { GET as rest } from "../src/app/api/v1/[...path]/route";
import { GET as card } from "../src/app/api/cards/[id]/route";
import { POST as webhook } from "../src/app/api/webhooks/centaur/route";
import { createHmac } from "node:crypto";
test("permission scopes require a reference and do not infer grants from credentials", () => {
  const env = {
    NODE_ENV: "production",
    CENTAUR_API_KEY: "present",
    ADMIN_TOKEN: "present",
  };
  assert.equal(centaurPermission("ingest", env), false);
  assert.equal(
    centaurPermission("distribute", {
      ...env,
      CENTAUR_ALLOWED_OPERATIONS: "analyze,distribute",
    }),
    false,
  );
  assert.equal(
    centaurPermission("distribute", {
      ...env,
      CENTAUR_DATA_PERMISSION_REFERENCE: "approval",
      CENTAUR_ALLOWED_OPERATIONS: "analyze,distribute",
    }),
    true,
  );
  assert.equal(
    centaurPermission("publish", {
      ...env,
      CENTAUR_DATA_PERMISSION_REFERENCE: "approval",
      CENTAUR_ALLOWED_OPERATIONS: "analyze,distribute",
    }),
    false,
  );
});
test("revocation denies alternate I/O paths before requests, cached reads or persistence", async () => {
  const before = { ...process.env };
  Object.assign(process.env, {
    NODE_ENV: "production",
    CENTAUR_LOCAL_TESTING: "true",
    CENTAUR_ALLOWED_OPERATIONS: "",
    CENTAUR_DATA_PERMISSION_REFERENCE: "",
  });
  const cache = (
    globalThis as typeof globalThis & {
      crowdzeroAnalyses?: Map<string, { at: number; value: unknown }>;
    }
  ).crowdzeroAnalyses;
  cache?.set("7D", {
    at: Date.now(),
    value: { raw: { evidence: "blocked-cached-evidence" } },
  });
  let called = false;
  const fetcher: typeof fetch = async () => {
    called = true;
    throw Error("Unexpected network");
  };
  try {
    for (const operation of [
      () => centaur("/traders"),
      () => analyze(),
      () => Promise.resolve(syncData()),
      () => claimWebhook("event", {}),
      () =>
        saveMarketPrices([], undefined, async () => {
          called = true;
          return null;
        }),
      () => materialize({} as never),
      () => runTool("get_consensus", { asset: "BTC" }),
      () =>
        publishXPost(
          {
            appUrl: "http://localhost:3000",
            userAccessToken: "isolated",
            fetcher,
          },
          { text: "test" },
        ),
      () => publishXAlertForOperator("report", { confirmed: true }),
    ])
      await assert.rejects(
        async () => operation(),
        /Centaur data-use permission/,
      );
    assert.equal(called, false);
    process.env.ADMIN_TOKEN = "isolated-operator";
    process.env.CRON_SECRET = "isolated-cron";
    assert.equal(
      (
        await bearerSync(
          new Request("http://localhost/api/admin/sync", {
            method: "POST",
            headers: { authorization: "Bearer isolated-operator" },
          }),
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await cron(
          new Request("http://localhost/api/cron", {
            headers: { authorization: "Bearer isolated-cron" },
          }),
        )
      ).status,
      403,
    );
    const blocked = await rest(
      new Request("http://localhost:3000/api/v1/overview"),
      { params: Promise.resolve({ path: ["overview"] }) },
    );
    assert.equal(blocked.status, 403);
    assert.equal(
      (
        await card(new Request("http://localhost:3000/api/cards/report"), {
          params: Promise.resolve({ id: "report" }),
        })
      ).status,
      403,
    );
    process.env.CENTAUR_WEBHOOK_SECRET = "isolated-webhook-secret";
    const timestamp = String(Math.floor(Date.now() / 1000)),
      body = JSON.stringify({ id: "event-1", type: "position" });
    const signature = createHmac("sha256", process.env.CENTAUR_WEBHOOK_SECRET)
      .update(timestamp + "." + body)
      .digest("hex");
    const response = await webhook(
      new Request("http://localhost:3000/api/webhooks/centaur", {
        method: "POST",
        headers: { "centaur-signature": `t=${timestamp},v1=${signature}` },
        body,
      }),
    );
    assert.equal(response.status, 403);
  } finally {
    cache?.delete("7D");
    for (const key of Object.keys(process.env))
      if (!(key in before)) delete process.env[key];
    Object.assign(process.env, before);
  }
});
test("local testing cannot grant ingestion or publishing and HTTP access requires its own token", async () => {
  const before = { ...process.env };
  Object.assign(process.env, {
    NODE_ENV: "test",
    CENTAUR_LOCAL_TESTING: "true",
    CENTAUR_LOCAL_TEST_TOKEN: "isolated-local-testing-token-123456789",
    CENTAUR_ALLOWED_OPERATIONS: "",
    CENTAUR_DATA_PERMISSION_REFERENCE: "",
  });
  try {
    assert.equal(centaurPermission("store"), true);
    assert.equal(centaurPermission("analyze"), true);
    assert.equal(centaurPermission("ingest"), false);
    assert.equal(centaurPermission("publish"), false);
    assert.equal(centaurPermission("distribute"), false);
    assert.equal(
      withCentaurRequest(new Request("http://localhost"), () =>
        centaurPermission("distribute"),
      ),
      false,
    );
    assert.equal(
      withCentaurRequest(
        new Request("http://localhost", {
          headers: {
            "x-crowdzero-local-test-token":
              process.env.CENTAUR_LOCAL_TEST_TOKEN!,
          },
        }),
        () => centaurPermission("distribute"),
      ),
      true,
    );
    assert.equal(centaurPermission("distribute"), false);
  } finally {
    for (const key of Object.keys(process.env))
      if (!(key in before)) delete process.env[key];
    Object.assign(process.env, before);
  }
});

test("private source APIs cannot bypass distribution gates while owner security notifications and deletion remain available", async () => {
  const { createUserHandler } = await import("../src/lib/user-handler");
  const before = { ...process.env };
  Object.assign(process.env, {
    NODE_ENV: "production",
    CENTAUR_LOCAL_TESTING: "false",
    CENTAUR_ALLOWED_OPERATIONS: "",
    CENTAUR_DATA_PERMISSION_REFERENCE: "",
  });
  let analyzed = false,
    deleted = false;
  const db = {
    collection: () => ({
      createIndex: async () => {},
      findOne: async () => null,
      deleteOne: async (query: unknown) => {
        assert.deepEqual(query, { userId: "alice", id: "123" });
        deleted = true;
      },
      find: (query: { userId: string; kind: string }) => {
        assert.equal(query.userId, "alice");
        assert.equal(query.kind, "security");
        const cursor = {
          sort: () => cursor,
          limit: () => cursor,
          toArray: async () => [
            {
              id: "account-security",
              kind: "security",
              title: "Your password was changed",
            },
          ],
        };
        return cursor;
      },
      countDocuments: async (query: { kind: string }) => {
        assert.equal(query.kind, "security");
        return 1;
      },
    }),
  };
  try {
    const access = (async () => ({
      user: { id: "alice" },
      db,
    })) as unknown as typeof import("../src/lib/user-access").userAccess;
    const getAnalysis = (async () => {
      analyzed = true;
      throw Error("No source analysis allowed");
    }) as typeof analyze;
    const handle = createUserHandler(access, getAnalysis);
    const args = (resource: string) => ({
      params: Promise.resolve({ resource }),
    });
    const response = await handle(
      new Request("http://localhost:3000/api/user/notifications"),
      args("notifications"),
    );
    assert.equal(response.status, 200);
    assert.equal((await response.json()).unread, 1);
    assert.equal(
      (
        await handle(
          new Request("http://localhost:3000/api/user/following", {
            method: "POST",
            headers: {
              origin: "http://localhost:3000",
              "content-type": "application/json",
            },
            body: JSON.stringify({ id: "123" }),
          }),
          args("following"),
        )
      ).status,
      403,
    );
    assert.equal(analyzed, false);
    assert.equal(
      (
        await handle(
          new Request("http://localhost:3000/api/user/following", {
            method: "DELETE",
            headers: {
              origin: "http://localhost:3000",
              "content-type": "application/json",
            },
            body: JSON.stringify({ id: "123" }),
          }),
          args("following"),
        )
      ).status,
      200,
    );
    assert.equal(deleted, true);
  } finally {
    for (const key of Object.keys(process.env))
      if (!(key in before)) delete process.env[key];
    Object.assign(process.env, before);
  }
});
