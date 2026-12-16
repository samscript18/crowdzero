import test from "node:test";
import assert from "node:assert/strict";
import {
  oauth1Authorization,
  publishXPost,
  xRetryAfter,
  xPublishingOptions,
  XAmbiguousError,
} from "../src/lib/x-api";
import { deliverXOnce } from "../src/lib/x-delivery";
import type { Db } from "mongodb";
import type { Alert } from "../src/lib/types";
const credentials = {
  consumerKey: "9djdj82h48djs9d2",
  consumerSecret: "j49sk3j29djd",
  accessToken: "kkk9d7dh3k39sjv7",
  accessTokenSecret: "dh893hdasih9",
};
test("OAuth 1 signing matches the RFC 5849 vector with duplicate and encoded parameters", () => {
  const header = oauth1Authorization(
    "http://example.com/request?b5=%3D%253D&a3=a&c%40=&a2=r%20b",
    "POST",
    credentials,
    {
      nonce: "7d8f3e4a",
      timestamp: "137131201",
      form: new URLSearchParams("c2&a3=2+q"),
    },
  );
  assert.match(
    header,
    /oauth_signature="r6%2FTJjbCOr97%2F%2BUU0NsvSne7s5g%3D"/,
  );
  assert.doesNotMatch(header, /j49sk3j29djd|dh893hdasih9/);
});
test("publishing never reuses X identity or app-only bearer credentials", () => {
  assert.throws(
    () =>
      xPublishingOptions({
        X_AUTH_CLIENT_ID: "login",
        X_AUTH_CLIENT_SECRET: "login-secret",
        X_BEARER_TOKEN: "app-only",
      }),
    /user-context/,
  );
});
test("legacy media upload and text signing use explicit endpoints and attach the returned image", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.includes("/api/cards/"))
      return new Response(new Uint8Array([1, 2]));
    if (url.includes("media/upload"))
      return Response.json({ media_id_string: "media-1" });
    return Response.json({ id_str: "post-1" });
  };
  const result = await publishXPost(
    { oauth1: credentials, appUrl: "http://localhost:3000", fetcher },
    { text: "Evidence", cardPath: "/api/cards/report" },
  );
  assert.equal(result.status, "sent");
  assert.equal(calls[1].url, "https://upload.x.com/1.1/media/upload.json");
  assert.ok(calls[1].init?.body instanceof FormData);
  assert.match(
    new Headers(calls[1].init?.headers).get("authorization") || "",
    /^OAuth /,
  );
  assert.equal(
    new URLSearchParams(String(calls[2].init?.body)).get("media_ids"),
    "media-1",
  );
  assert.equal(
    new URLSearchParams(String(calls[2].init?.body)).get("status"),
    "Evidence",
  );
});
test("post transport failures are ambiguous; media throttling never proceeds to post creation", async () => {
  await assert.rejects(
    () =>
      publishXPost(
        {
          userAccessToken: "isolated",
          appUrl: "http://localhost",
          fetcher: async () => {
            throw Error("socket");
          },
        },
        { text: "test" },
      ),
    XAmbiguousError,
  );
  let count = 0;
  const result = await publishXPost(
    {
      userAccessToken: "isolated",
      appUrl: "http://localhost",
      fetcher: async () =>
        ++count === 1
          ? new Response(new Uint8Array([1]))
          : new Response("", {
              status: 429,
              headers: { "retry-after": "3600" },
            }),
    },
    { text: "test", cardPath: "/api/cards/id" },
  );
  assert.deepEqual(result, { status: "rate_limited", retryAfter: 3600 });
  assert.equal(count, 2);
  assert.equal(xRetryAfter(new Response("", { status: 429 })), 60);
});
function ledger(failSuccess = false) {
  let row: Record<string, any> | undefined;
  const db = {
    collection: () => ({
      createIndex: async () => {},
      insertOne: async (value: Record<string, any>) => {
        if (row) throw { code: 11000 };
        row = { ...value };
      },
      findOne: async () => row && { ...row },
      findOneAndUpdate: async (_q: unknown, change: Record<string, any>) => {
        if (
          !row ||
          !["ready", "rate_limited"].includes(row.status) ||
          (row.retryAt && row.retryAt > new Date())
        )
          return null;
        Object.assign(row, change.$set);
        row.attempts++;
        return { ...row };
      },
      updateOne: async (_q: unknown, change: Record<string, any>) => {
        if (failSuccess && change.$set.status === "sent")
          throw Error("isolated persistence failure");
        Object.assign(row!, change.$set);
        return { modifiedCount: 1 };
      },
    }),
  };
  return { db: db as unknown as Db, row: () => row! };
}
test("a durable claim prevents concurrent and repeated posts; cooldowns persist without sleeping", async () => {
  const l = ledger(),
    alert = { id: "one" } as Alert,
    options = { appUrl: "http://localhost", userAccessToken: "isolated" };
  let sent = 0;
  const send = async () => {
    sent++;
    await Promise.resolve();
    return { status: "sent" as const, postId: "post-1" };
  };
  await Promise.all([
    deliverXOnce(l.db, alert, options, { text: "one" }, send),
    deliverXOnce(l.db, alert, options, { text: "one" }, send),
  ]);
  assert.equal(sent, 1);
  assert.equal(l.row().status, "sent");
  await deliverXOnce(l.db, alert, options, { text: "one" }, send);
  assert.equal(sent, 1);
  const limited = ledger();
  let calls = 0;
  const rate = async () => {
    calls++;
    return { status: "rate_limited" as const, retryAfter: 3600 };
  };
  await deliverXOnce(limited.db, alert, options, { text: "one" }, rate);
  assert.ok(limited.row().retryAt.getTime() > Date.now() + 3500000);
  assert.equal(
    (await deliverXOnce(limited.db, alert, options, { text: "one" }, rate))
      .status,
    "blocked",
  );
  assert.equal(calls, 1);
  const unknown = ledger();
  await assert.rejects(() =>
    deliverXOnce(unknown.db, alert, options, { text: "one" }, async () => {
      throw new XAmbiguousError("uncertain");
    }),
  );
  assert.equal(unknown.row().status, "unknown");
  assert.equal(
    (await deliverXOnce(unknown.db, alert, options, { text: "one" }, send))
      .status,
    "blocked",
  );
  assert.equal(sent, 1);
});

test("a lost success acknowledgment blocks a second publication", async () => {
  const l = ledger(true),
    alert = { id: "lost-ack" } as Alert;
  let calls = 0;
  const send = async () => {
    calls++;
    return { status: "sent" as const, postId: "post-1" };
  };
  await assert.rejects(
    () =>
      deliverXOnce(
        l.db,
        alert,
        { appUrl: "http://localhost", userAccessToken: "isolated" },
        { text: "one" },
        send,
      ),
    XAmbiguousError,
  );
  assert.equal(l.row().status, "unknown");
  assert.equal(
    (
      await deliverXOnce(
        l.db,
        alert,
        { appUrl: "http://localhost", userAccessToken: "isolated" },
        { text: "one" },
        send,
      )
    ).status,
    "blocked",
  );
  assert.equal(calls, 1);
});
