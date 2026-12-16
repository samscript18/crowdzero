import test from "node:test";
import assert from "node:assert/strict";
import { createAdministrationHandler } from "../src/lib/administration-handler";
import { createAccountHandler } from "../src/lib/account-handler";
import type { adminAccess, userAccess } from "../src/lib/user-access";
const context = (key: string, value: string) => ({
  params: Promise.resolve({ [key]: value }),
});
const request = (path: string, body?: unknown) =>
  new Request("http://localhost:3000/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      origin: "http://localhost:3000",
      "content-type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
test("administration operations reject failed role authorization before database access", async () => {
  const handler = createAdministrationHandler((async () => {
    throw Error("FORBIDDEN");
  }) as typeof adminAccess);
  for (const section of [
    "users",
    "sync",
    "alerts",
    "publications",
    "x-test",
    "audit-logs",
    "health",
  ]) {
    const response = await handler(
      request("administration/" + section, {
        userId: "victim",
        action: "suspend",
      }),
      context("section", section) as { params: Promise<{ section: string }> },
    );
    assert.equal(response.status, 403);
    assert.doesNotMatch(await response.text(), /password|token|secret/i);
  }
});
test("user suspension and session revocation record the authenticated operator", async () => {
  const calls: unknown[] = [];
  const logs: Record<string, unknown>[] = [];
  const access = (async () => ({
    user: { id: "operator" },
    db: {
      collection: () => ({
        insertOne: async (log: Record<string, unknown>) => logs.push(log),
      }),
    },
    service: {
      $context: Promise.resolve({
        internalAdapter: {
          findUserById: async () => ({ id: "target" }),
          updateUser: async (...args: unknown[]) => calls.push(args),
          deleteUserSessions: async (id: string) => calls.push(id),
        },
      }),
    },
  })) as unknown as typeof adminAccess;
  const handler = createAdministrationHandler(access);
  const response = await handler(
    request("administration/users", {
      userId: "target",
      action: "suspend",
      actorId: "forged",
    }),
    { params: Promise.resolve({ section: "users" }) },
  );
  assert.equal(response.status, 200);
  assert.deepEqual(calls, [["target", { suspended: true }], "target"]);
  assert.equal(logs.length, 2);
  assert.ok(logs.every((log) => log.actorId === "operator"));
  assert.equal(logs[1].state, "completed");
});
test("account deletion requires recent sign-in and deletes only personal records", async () => {
  const deleted: string[] = [],
    operations: { name: string; query: unknown }[] = [];
  let fresh = false;
  const access = (async () => ({
    user: { id: "alice" },
    session: {
      session: { createdAt: new Date(Date.now() - (fresh ? 0 : 3600000)) },
    },
    db: {
      collection: (name: string) => ({
        findOne: async () => null,
        deleteMany: async (query: unknown) => {
          operations.push({ name, query });
        },
      }),
    },
    service: {
      $context: Promise.resolve({
        internalAdapter: {
          deleteUserSessions: async (id: string) =>
            deleted.push("sessions:" + id),
          deleteUser: async (id: string) => deleted.push("user:" + id),
        },
      }),
    },
  })) as unknown as typeof userAccess;
  const handler = createAccountHandler(access);
  const args = { params: Promise.resolve({ action: "delete" }) };
  assert.equal(
    (
      await handler(
        request("account/delete", { confirm: "DELETE MY ACCOUNT" }),
        args,
      )
    ).status,
    403,
  );
  assert.equal(operations.length, 0);
  fresh = true;
  assert.equal(
    (
      await handler(
        request("account/delete", { confirm: "DELETE MY ACCOUNT" }),
        args,
      )
    ).status,
    200,
  );
  assert.deepEqual(deleted, ["sessions:alice", "user:alice"]);
  assert.ok(operations.length > 5);
  assert.ok(
    operations.every(
      (op) =>
        ![
          "traders",
          "positions",
          "openPositions",
          "alerts",
          "assets",
          "events",
        ].includes(op.name),
    ),
  );
  assert.ok(
    operations.every((op) => JSON.stringify(op.query) === '{"userId":"alice"}'),
  );
});

test("account export streams beyond ten thousand rows and excludes authentication collections", async () => {
  const names: string[] = [];
  const access = (async () => ({
    user: { id: "alice", name: "Alice", email: "alice@example.com" },
    session: { session: {} },
    db: {
      collection: (name: string) => {
        names.push(name);
        return {
          find: (
            query: unknown,
            options: { projection: Record<string, number> },
          ) => {
            assert.deepEqual(query, { userId: "alice" });
            assert.equal(options.projection.token, 0);
            assert.equal(options.projection.tokenHash, 0);
            return {
              batchSize: () => ({
                async *[Symbol.asyncIterator]() {
                  if (name === "personal_following")
                    for (let i = 0; i < 10001; i++)
                      yield { id: String(i), userId: "alice" };
                },
              }),
            };
          },
        };
      },
    },
    service: { $context: Promise.resolve({ internalAdapter: {} }) },
  })) as unknown as typeof userAccess;
  const handler = createAccountHandler(access);
  const response = await handler(request("account/export"), {
    params: Promise.resolve({ action: "export" }),
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.personal_following.length, 10001);
  assert.ok(!names.includes("account"));
  assert.ok(!names.includes("session"));
  assert.ok(!names.includes("telegramLinkTokens"));
  assert.match(response.headers.get("cache-control") || "", /no-store/);
});

test("publication retries preserve sent and ambiguous deliveries and reset only confirmed failures", async () => {
  const oldPublish = process.env.PUBLISH_ALERTS,
    oldPermission = process.env.CENTAUR_DATA_PERMISSION_REFERENCE;
  process.env.PUBLISH_ALERTS = "true";
  process.env.CENTAUR_DATA_PERMISSION_REFERENCE = "isolated-permission-record";
  try {
    const deliveries: Record<string, { status: string }> = {
      x: { status: "sent" },
      "telegram:1": { status: "failed" },
      "telegram:2": { status: "unknown" },
      "telegram:3": { status: "sending" },
    };
    const reset: string[] = [];
    const logs: unknown[] = [];
    const access = (async () => ({
      user: { id: "operator" },
      service: { $context: Promise.resolve({ internalAdapter: {} }) },
      db: {
        collection: (name: string) => ({
          createIndex: async () => {},
          insertOne: async (log: unknown) => logs.push(log),
          updateOne: async (
            query: Record<string, unknown>,
            update: { $unset?: Record<string, unknown> },
          ) => {
            if (name === "alerts" && update.$unset) {
              const key = Object.keys(update.$unset)[0].slice(
                "deliveries.".length,
              );
              assert.equal(deliveries[key]?.status, "failed");
              reset.push(key);
              delete deliveries[key];
              return { modifiedCount: 1 };
            }
            return { modifiedCount: 1 };
          },
        }),
      },
    })) as unknown as typeof adminAccess;
    const load = (async () => [
      { id: "alert-1", deliveries },
    ]) as unknown as typeof import("../src/lib/store").readAlerts;
    const handler = createAdministrationHandler(access, load);
    const args = { params: Promise.resolve({ section: "alerts" }) };
    const response = await handler(
      request("administration/alerts", {
        operation: "retry",
        alertId: "alert-1",
        confirm: "APPROVE_PUBLICATION",
        confirmProviderNotDelivered: true,
      }),
      args,
    );
    assert.equal(response.status, 200);
    assert.deepEqual(reset, ["telegram:1"]);
    assert.equal(deliveries.x.status, "sent");
    assert.equal(deliveries["telegram:2"].status, "unknown");
    assert.equal(deliveries["telegram:3"].status, "sending");
    assert.equal(logs.length, 1);
    assert.equal(
      (
        await handler(
          request("administration/alerts", {
            operation: "retry",
            alertId: "alert-1",
            confirm: "APPROVE_PUBLICATION",
            confirmProviderNotDelivered: true,
          }),
          args,
        )
      ).status,
      409,
    );
  } finally {
    if (oldPublish === undefined) delete process.env.PUBLISH_ALERTS;
    else process.env.PUBLISH_ALERTS = oldPublish;
    if (oldPermission === undefined)
      delete process.env.CENTAUR_DATA_PERMISSION_REFERENCE;
    else process.env.CENTAUR_DATA_PERMISSION_REFERENCE = oldPermission;
  }
});

test("Telegram connection links fit the start parameter limit and store only a hash", async () => {
  const original = process.env.TELEGRAM_BOT_USERNAME;
  process.env.TELEGRAM_BOT_USERNAME = "  @fixture_bot  ";
  const records: Record<string, unknown>[] = [];
  try {
    const access = (async () => ({
      user: { id: "alice" },
      service: { $context: Promise.resolve({}) },
      db: {
        collection: () => ({
          createIndex: async () => "",
          deleteMany: async () => ({}),
          insertOne: async (row: Record<string, unknown>) => {
            records.push(row);
          },
        }),
      },
    })) as unknown as typeof userAccess;
    const response = await createAccountHandler(access)(
      request("account/telegram-link", {}),
      {
        params: Promise.resolve({ action: "telegram-link" }),
      },
    );
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(new URL(result.url).pathname, "/fixture_bot");
    const payload = new URL(result.url).searchParams.get("start")!;
    assert.match(payload, /^link_[a-f0-9]{48}$/);
    assert.ok(payload.length <= 64);
    const { createHash } = await import("node:crypto");
    assert.equal(
      records[0].tokenHash,
      createHash("sha256").update(payload.slice(5)).digest("hex"),
    );
    assert.equal(records[0].userId, "alice");
    assert.equal(records[0].token, undefined);
  } finally {
    if (original === undefined) delete process.env.TELEGRAM_BOT_USERNAME;
    else process.env.TELEGRAM_BOT_USERNAME = original;
  }
});

test("session revocation resolves owned IDs on the server and forwards cookie clearing", async () => {
  const revoked: string[] = [];
  let allRevoked = false;
  const access = (async () => ({
    user: { id: "alice" },
    service: {
      $context: Promise.resolve({}),
      api: {
        listSessions: async () => [
          { id: "owned", token: "private-session-token" },
        ],
        revokeSession: async (args: {
          body: { token: string };
          asResponse: boolean;
        }) => {
          assert.equal(args.asResponse, true);
          revoked.push(args.body.token);
          return Response.json(
            { status: true },
            {
              headers: {
                "set-cookie": "session=; Max-Age=0; Path=/; HttpOnly",
              },
            },
          );
        },
        revokeSessions: async () => {
          allRevoked = true;
          return Response.json(
            { status: true },
            {
              headers: {
                "set-cookie": "session=; Max-Age=0; Path=/; HttpOnly",
              },
            },
          );
        },
      },
    },
  })) as unknown as typeof userAccess;
  const handler = createAccountHandler(access);
  const args = { params: Promise.resolve({ action: "revoke-session" }) };
  assert.equal(
    (
      await handler(
        request("account/revoke-session", { id: "someone-else" }),
        args,
      )
    ).status,
    404,
  );
  assert.equal(
    (await handler(request("account/revoke-session", {}), args)).status,
    400,
  );
  assert.deepEqual(revoked, []);
  const foreignOrigin = new Request(
    "http://localhost:3000/api/account/revoke-session",
    {
      method: "POST",
      headers: {
        origin: "https://foreign.example",
        "content-type": "application/json",
      },
      body: JSON.stringify({ id: "owned" }),
    },
  );
  assert.equal((await handler(foreignOrigin, args)).status, 403);
  assert.deepEqual(revoked, []);
  const response = await handler(
    request("account/revoke-session", { id: "owned" }),
    args,
  );
  assert.deepEqual(revoked, ["private-session-token"]);
  assert.match(response.headers.get("set-cookie") || "", /Max-Age=0/);
  assert.deepEqual(await response.json(), { status: true });
  const all = await handler(request("account/revoke-all-sessions", {}), {
    params: Promise.resolve({ action: "revoke-all-sessions" }),
  });
  assert.equal(allRevoked, true);
  assert.match(all.headers.get("set-cookie") || "", /Max-Age=0/);
});
