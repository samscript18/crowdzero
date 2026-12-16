import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import type { adminAccess } from "../src/lib/user-access";
import { createXPublishingHandler } from "../src/lib/x-publishing-handler";
import {
  connectedXPublishingOptions,
  openPublishingSecret,
  publishingScopes,
  sealPublishingSecret,
} from "../src/lib/x-publishing-connection";
import type { Db } from "mongodb";
const origin = "http://localhost:3000";
function fixture(username = "Crowd_zero", denied = false) {
  const states: Record<string, any>[] = [];
  let connection: Record<string, any> | null = null;
  const calls: string[] = [];
  let exchangedVerifier = "";
  const db = {
    collection: (name: string) => ({
      createIndex: async () => "",
      insertOne: async (row: Record<string, any>) => {
        if (name === "xPublishingOAuthStates") states.push(row);
      },
      findOne: async () => connection,
      findOneAndDelete: async (query: Record<string, any>) => {
        const index = states.findIndex(
          (row) =>
            row.stateHash === query.stateHash &&
            row.bindingHash === query.bindingHash &&
            row.actorId === query.actorId &&
            row.sessionId === query.sessionId &&
            row.expiresAt > query.expiresAt.$gt,
        );
        if (index < 0) return null;
        return states.splice(index, 1)[0];
      },
      updateOne: async (
        query: Record<string, any>,
        update: Record<string, any>,
        options?: { upsert?: boolean },
      ) => {
        if (!connection && !options?.upsert) return { modifiedCount: 0 };
        if (query.version && query.version !== connection?.version)
          return { modifiedCount: 0 };
        if (query.reconnectRequired && connection?.reconnectRequired === true)
          return { modifiedCount: 0 };
        connection = {
          ...(connection || { id: "x-publishing" }),
          ...update.$set,
        };
        return { modifiedCount: 1 };
      },
    }),
  } as unknown as Db;
  const access = (async () => {
    if (denied) throw Error("Forbidden");
    return {
      user: { id: "admin" },
      session: { session: { id: "session" } },
      db,
    };
  }) as unknown as typeof adminAccess;
  const fetcher = (async (url, options) => {
    calls.push(String(url));
    if (String(url).endsWith("/token")) {
      const form = options?.body as URLSearchParams;
      exchangedVerifier = form.get("code_verifier") || "";
      return Response.json({
        access_token: "secret-access",
        refresh_token: "secret-refresh",
        expires_in: 7200,
        scope: publishingScopes.join(" "),
      });
    }
    assert.equal(String(url), "https://api.x.com/2/users/me");
    return Response.json({ data: { id: "123", username } });
  }) as typeof fetch;
  const handler = createXPublishingHandler(access, fetcher);
  const start = () =>
    handler(
      new Request(`${origin}/api/administration/x-publishing`, {
        method: "POST",
        headers: { origin },
      }),
    );
  const callback = (state: string, cookie: string) =>
    handler(
      new Request(
        `${origin}/api/administration/x-publishing/callback?code=code&state=${state}`,
        { headers: { cookie } },
      ),
    );
  return {
    db,
    states,
    calls,
    start,
    callback,
    handler,
    fetcher,
    connection: () => connection,
    verifier: () => exchangedVerifier,
  };
}
test("publishing OAuth connection and refresh use isolated credentials and browser-bound authorization", async (t) => {
  const configuration = {
    X_PUBLISH_CLIENT_ID: "publishing-client",
    X_PUBLISH_CLIENT_SECRET: "publishing-secret",
    X_PUBLISH_ACCOUNT_USERNAME: "crowd_zero",
    BETTER_AUTH_SECRET: "fixture-encryption-key-longer-than-32-characters",
    BETTER_AUTH_URL: origin,
    APP_URL: origin,
  };
  const original = Object.fromEntries(
    Object.keys(configuration).map((key) => [key, process.env[key]]),
  );
  Object.assign(process.env, configuration);
  try {
    await t.test(
      "start, callback and status keep tokens encrypted and out of browser responses",
      async () => {
        const f = fixture();
        const response = await f.start();
        assert.equal(response.status, 200);
        const url = new URL((await response.json()).url);
        assert.equal(url.searchParams.get("client_id"), "publishing-client");
        assert.equal(url.searchParams.get("code_challenge_method"), "S256");
        const state = url.searchParams.get("state")!;
        const cookie = response.headers.get("set-cookie")!.split(";")[0];
        assert.ok(!JSON.stringify(f.states).includes(state));
        const callback = await f.callback(state, cookie);
        assert.equal(callback.status, 303);
        assert.match(callback.headers.get("location")!, /x=connected$/);
        assert.equal(
          createHash("sha256").update(f.verifier()).digest("base64url"),
          url.searchParams.get("code_challenge"),
        );
        assert.equal(
          openPublishingSecret(f.connection()!.accessToken),
          "secret-access",
        );
        assert.ok(!JSON.stringify(f.connection()).includes("secret-access"));
        const status = await f.handler(
          new Request(`${origin}/api/administration/x-publishing`),
        );
        const payload = await status.json();
        assert.equal(payload.connected, true);
        assert.ok(!JSON.stringify(payload).includes("secret-access"));
        assert.equal(f.calls.length, 2);
        await f.callback(state, cookie);
        assert.equal(f.calls.length, 2, "callbacks cannot be replayed");
      },
    );
    await t.test(
      "wrong browser, expired state and personal X accounts cannot connect",
      async () => {
        const f = fixture("personal_account");
        const response = await f.start();
        const url = new URL((await response.json()).url);
        const cookie = response.headers.get("set-cookie")!.split(";")[0];
        await f.callback(
          url.searchParams.get("state")!,
          "crowdzero_x_publishing=wrong",
        );
        assert.equal(f.calls.length, 0);
        const result = await f.callback(url.searchParams.get("state")!, cookie);
        assert.match(result.headers.get("location")!, /x=wrong-account$/);
        assert.equal(f.connection(), null);
        const expired = fixture();
        const start = await expired.start();
        const expiredUrl = new URL((await start.json()).url);
        expired.states[0].expiresAt = new Date(0);
        await expired.callback(
          expiredUrl.searchParams.get("state")!,
          start.headers.get("set-cookie")!.split(";")[0],
        );
        assert.equal(expired.calls.length, 0);
      },
    );
    await t.test(
      "administrator role and origin are required to initiate authorization",
      async () => {
        assert.equal((await fixture("Crowd_zero", true).start()).status, 403);
        const f = fixture();
        const result = await f.handler(
          new Request(`${origin}/api/administration/x-publishing`, {
            method: "POST",
            headers: { origin: "https://foreign.example" },
          }),
        );
        assert.equal(result.status, 403);
        assert.equal(f.states.length, 0);
      },
    );
    await t.test(
      "expired tokens rotate safely; failed refresh requires reconnection",
      async () => {
        const f = fixture();
        const start = await f.start();
        const url = new URL((await start.json()).url);
        await f.callback(
          url.searchParams.get("state")!,
          start.headers.get("set-cookie")!.split(";")[0],
        );
        f.connection()!.expiresAt = new Date(0);
        const publisher = await connectedXPublishingOptions(f.db, f.fetcher);
        assert.equal(publisher.userAccessToken, "secret-access");
        assert.equal(f.connection()!.reconnectRequired, false);
        f.connection()!.expiresAt = new Date(0);
        const failure = (async () =>
          Response.json(
            { error: "invalid_grant" },
            { status: 400 },
          )) as typeof fetch;
        await assert.rejects(() => connectedXPublishingOptions(f.db, failure));
        assert.equal(f.connection()!.reconnectRequired, true);
        await assert.rejects(
          () => connectedXPublishingOptions(f.db, f.fetcher),
          /Reconnect/,
        );
      },
    );
    await t.test(
      "account restriction blocks unverified environment-token fallback and ciphertext tampering",
      async () => {
        await assert.rejects(
          () => connectedXPublishingOptions(fixture().db),
          /verified platform/,
        );
        const secret = sealPublishingSecret("token");
        const [iv, tag, encrypted] = secret.split(".");
        const bytes = Buffer.from(encrypted, "base64url");
        bytes[0] ^= 1;
        assert.throws(() =>
          openPublishingSecret(
            [iv, tag, bytes.toString("base64url")].join("."),
          ),
        );
      },
    );
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
