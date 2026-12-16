import test from "node:test";
import assert from "node:assert/strict";
import { createUserHandler } from "../src/lib/user-handler";
import type { userAccess } from "../src/lib/user-access";
import type { analyze } from "../src/lib/service";
function fixture() {
  const tables = new Map<string, Record<string, unknown>[]>();
  let owner = "alice";
  const match = (
    row: Record<string, unknown>,
    query: Record<string, unknown>,
  ) =>
    Object.entries(query).every(([k, v]) =>
      typeof v === "object" && v !== null && "$gt" in v
        ? String(row[k]) > String((v as { $gt: unknown }).$gt)
        : typeof v === "object" && v !== null && "$ne" in v
          ? row[k] !== v.$ne
          : row[k] === v,
    );
  const db = {
    collection: (name: string) => {
      const rows = tables.get(name) || [];
      tables.set(name, rows);
      return {
        createIndex: async () => "",
        countDocuments: async (query: Record<string, unknown>) =>
          rows.filter((row) => match(row, query)).length,
        find: (
          query: Record<string, unknown>,
          options?: { projection?: Record<string, unknown> },
        ) => {
          let result = rows
            .filter((r) => match(r, query))
            .map((r) => ({ ...r }));
          const cursor = {
            sort: () => cursor,
            limit: (n: number) => {
              result = result.slice(0, n);
              return cursor;
            },
            toArray: async () =>
              result.map((r) => {
                for (const [k, v] of Object.entries(options?.projection || {}))
                  if (v === 0) delete r[k];
                return r;
              }),
          };
          return cursor;
        },
        findOne: async (q: Record<string, unknown>) =>
          rows.find((r) => match(r, q)) || null,
        updateOne: async (
          q: Record<string, unknown>,
          update: {
            $set?: Record<string, unknown>;
            $setOnInsert?: Record<string, unknown>;
          },
          options?: { upsert?: boolean },
        ) => {
          const row = rows.find((r) => match(r, q));
          if (row) Object.assign(row, update.$set);
          else if (options?.upsert)
            rows.push({ ...q, ...update.$setOnInsert, ...update.$set });
          return {};
        },
        updateMany: async (
          q: Record<string, unknown>,
          update: { $set: Record<string, unknown> },
        ) => {
          for (const row of rows.filter((r) => match(r, q)))
            Object.assign(row, update.$set);
        },
        deleteOne: async (q: Record<string, unknown>) => {
          const i = rows.findIndex((r) => match(r, q));
          if (i >= 0) rows.splice(i, 1);
        },
      };
    },
  };
  const access = (async () => ({
    user: { id: owner, name: owner },
    db,
  })) as unknown as typeof userAccess;
  const analyzeData = (async () => ({
    raw: { traders: [{ id: 1 }], assets: [{ id: 2 }] },
    findings: [
      {
        id: "report-1",
        title: "Real fixture evidence",
        traderIds: [1],
        severity: 30,
        kind: "divergence",
      },
    ],
    alerts: [],
    exposure: [{ theme: "Theme" }],
    reputations: [{ traderId: 1, score: 85, calls: 30 }],
  })) as unknown as typeof analyze;
  const handler = createUserHandler(access, analyzeData);
  return {
    tables,
    as: (id: string) => {
      owner = id;
    },
    call: (
      resource: string,
      body?: unknown,
      method = body ? "POST" : "GET",
      origin = "http://localhost:3000",
    ) =>
      handler(
        new Request("http://localhost:3000/api/user/" + resource, {
          method,
          headers: { origin, "content-type": "application/json" },
          ...(body ? { body: JSON.stringify(body) } : {}),
        }),
        { params: Promise.resolve({ resource }) },
      ),
  };
}
test("actual follows and saved-report handlers prevent duplicates and isolate owners", async () => {
  const f = fixture();
  for (const resource of ["following", "saved"]) {
    const id = resource === "following" ? "1" : "report-1";
    assert.equal((await f.call(resource, { id })).status, 200);
    assert.equal((await f.call(resource, { id })).status, 200);
    assert.equal(f.tables.get("personal_" + resource)?.length, 1);
    f.as("bob");
    assert.deepEqual((await (await f.call(resource)).json()).rows, []);
    await f.call(resource, { id }, "DELETE");
    assert.equal(f.tables.get("personal_" + resource)?.length, 1);
    f.as("alice");
    assert.equal((await (await f.call(resource)).json()).rows.length, 1);
  }
});
test("watchlist updates validate references and cannot rename or delete another owner records", async () => {
  const f = fixture();
  assert.equal(
    (
      await f.call("watchlists", {
        name: "Research",
        entries: [{ type: "asset", id: "2" }],
      })
    ).status,
    200,
  );
  const list = f.tables.get("personal_watchlists")![0];
  f.as("bob");
  await f.call("watchlists", { id: list.id, name: "Stolen", entries: [] });
  assert.equal(list.name, "Research");
  await f.call("watchlists", { id: list.id }, "DELETE");
  assert.equal(f.tables.get("personal_watchlists")?.length, 1);
  f.as("alice");
  assert.equal(
    (
      await f.call("watchlists", {
        id: list.id,
        name: "Updated",
        entries: [{ type: "asset", id: "unknown" }],
      })
    ).status,
    400,
  );
  assert.equal(list.name, "Research");
});
test("notification read operations enforce ownership and mutation requests enforce origin", async () => {
  const f = fixture();
  f.tables.set("personal_notifications", [
    { id: "n1", userId: "alice", readAt: null },
    { id: "n2", userId: "bob", readAt: null },
  ]);
  assert.equal((await f.call("notifications", { all: true })).status, 200);
  const rows = f.tables.get("personal_notifications")!;
  assert.ok(rows[0].readAt instanceof Date);
  assert.equal(rows[1].readAt, null);
  assert.equal(
    (await f.call("following", { id: "1" }, "POST", "https://evil.example"))
      .status,
    403,
  );
  assert.equal((await f.call("following", { id: "nonexistent" })).status, 400);
});

test("Telegram linking rejects expired tokens and token replay", async () => {
  const { redeemTelegramLink } = await import("../src/lib/telegram-link");
  const { createHash } = await import("node:crypto");
  const token = "a".repeat(64);
  let claimed = false;
  let expired = false;
  const links: unknown[] = [];
  const db = {
    collection: (name: string) =>
      name === "telegramLinkTokens"
        ? {
            findOneAndDelete: async (query: { tokenHash: string }) => {
              assert.equal(
                query.tokenHash,
                createHash("sha256").update(token).digest("hex"),
              );
              if (claimed || expired) return null;
              claimed = true;
              return { userId: "alice" };
            },
          }
        : {
            findOne: async () => null,
            insertOne: async (row: unknown) => {
              links.push(row);
            },
          },
  };
  const loader = (async () =>
    db) as unknown as typeof import("../src/lib/store").database;
  assert.equal(
    await redeemTelegramLink("invalid", "private-chat", loader),
    false,
  );
  expired = true;
  assert.equal(await redeemTelegramLink(token, "private-chat", loader), false);
  expired = false;
  assert.equal(await redeemTelegramLink(token, "private-chat", loader), true);
  assert.equal(await redeemTelegramLink(token, "other-chat", loader), false);
  assert.equal(links.length, 1);
});

test("relevant findings become persistent notifications once and read state survives refresh", async () => {
  const f = fixture();
  await f.call("following", { id: "1" });
  let response = await f.call("notifications");
  assert.equal(response.status, 200);
  let payload = await response.json();
  assert.equal(payload.rows.length, 1);
  assert.equal(payload.unread, 1);
  await f.call("notifications", { id: "report-1" });
  response = await f.call("notifications");
  payload = await response.json();
  assert.equal(payload.rows.length, 1);
  assert.equal(payload.unread, 0);
  assert.equal(f.tables.get("personal_notifications")?.length, 1);
});
test("quiet hours handle midnight and configured timezones", async () => {
  const { isQuietTime } = await import("../src/lib/personal-notifications");
  assert.equal(
    isQuietTime(new Date("2026-12-16T23:00:00Z"), "UTC", "22:00", "07:00"),
    true,
  );
  assert.equal(
    isQuietTime(new Date("2026-12-16T12:00:00Z"), "UTC", "22:00", "07:00"),
    false,
  );
  assert.equal(
    isQuietTime(
      new Date("2026-12-16T21:30:00Z"),
      "Africa/Lagos",
      "22:00",
      "07:00",
    ),
    true,
  );
  assert.equal(isQuietTime(new Date(), "Invalid/Zone", "22:00", "07:00"), true);
});

test("chunked request bodies are canceled when their byte limit is exceeded", async () => {
  const { boundedText } = await import("../src/lib/request-body");
  let canceled = false;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      controller.enqueue(new Uint8Array(10));
    },
    cancel() {
      canceled = true;
    },
  });
  const request = new Request("http://localhost:3000/api/user/preferences", {
    method: "POST",
    body: stream,
    duplex: "half",
  } as RequestInit);
  await assert.rejects(() => boundedText(request, 15), /BODY_TOO_LARGE/);
  assert.equal(canceled, true);
});
