import { onboardingDb } from "./helpers/onboarding-db";
import test from "node:test";
import assert from "node:assert/strict";
import {
  hasPasswordAccount,
  safeAccountRedirect,
  xIdentity,
} from "../src/lib/auth-policy";
import { authAvailability } from "../src/lib/auth";
import { GET } from "../src/app/api/auth/[...all]/route";
test("X identity transport requires a real confirmed email and uses immutable ID", async () => {
  let observed = "";
  const transport: typeof fetch = async (input) => {
    observed = String(input);
    return Response.json({
      data: {
        id: "1234",
        username: "mutable-name",
        name: "Person",
        confirmed_email: "person@example.com",
      },
    });
  };
  const identity = await xIdentity("test-transport-token", transport);
  assert.equal(identity?.user.id, "1234");
  assert.equal(identity?.user.email, "person@example.com");
  assert.equal(identity?.user.emailVerified, true);
  assert.match(observed, /profile_image_url/);
  assert.doesNotMatch(JSON.stringify(identity), /test-transport-token/);
});
test("X missing email, invalid ID and failed consent transport do not create fabricated identities", async () => {
  for (const data of [
    { id: "123", name: "No email" },
    { id: "mutable-username", confirmed_email: "person@example.com" },
    { id: "123", confirmed_email: "invalid" },
  ])
    assert.equal(
      await xIdentity("token", async () => Response.json({ data })),
      null,
    );
  assert.equal(
    await xIdentity("token", async () => new Response("", { status: 401 })),
    null,
  );
});
test("OAuth-only accounts are ineligible for credential password operations", () => {
  for (const accounts of [
    [],
    [{ providerId: "google" }],
    [{ providerId: "twitter" }],
  ])
    assert.equal(hasPasswordAccount(accounts), false);
  assert.equal(hasPasswordAccount([{ providerId: "credential" }]), true);
});
test("account redirects reject external, protocol-relative and backslash destinations", () => {
  for (const input of [
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/\nmalicious",
    undefined,
  ])
    assert.equal(safeAccountRedirect(input), "/dashboard");
  assert.equal(
    safeAccountRedirect("/dashboard/traders?window=1D"),
    "/dashboard/traders?window=1D",
  );
});
test("missing auth configuration fails closed without disclosing credentials", async () => {
  const saved = process.env.BETTER_AUTH_SECRET;
  delete process.env.BETTER_AUTH_SECRET;
  try {
    assert.deepEqual(authAvailability(), {
      email: false,
      google: false,
      twitter: false,
    });
    const response = await GET(
      new Request("http://localhost:3000/api/auth/get-session"),
    );
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      message: "Authentication is currently unavailable",
    });
  } finally {
    if (saved !== undefined) process.env.BETTER_AUTH_SECRET = saved;
  }
});

test("actual authentication pipeline verifies email, hashes passwords, expires and revokes sessions", async () => {
  const { memoryAdapter } = await import("better-auth/adapters/memory");
  const { createAccountAuth } = await import("../src/lib/auth");
  const keys = [
    "MONGODB_URI",
    "BETTER_AUTH_SECRET",
    "BETTER_AUTH_URL",
    "BREVO_API_KEY",
    "EMAIL_FROM",
  ];
  const old = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  Object.assign(process.env, {
    MONGODB_URI: "mongodb://isolated-test",
    BETTER_AUTH_SECRET: "test-secret-for-isolated-account-suite-123456",
    BETTER_AUTH_URL: "http://localhost:3000",
    BREVO_API_KEY: "isolated-transport",
    EMAIL_FROM: "accounts@example.com",
  });
  try {
    const store: Record<string, unknown[]> = {
      user: [],
      account: [],
      session: [],
      verification: [],
      rateLimit: [],
    };
    const acceptances: unknown[] = [];
    const db = {
      collection: () => ({
        updateOne: async (...args: unknown[]) => {
          acceptances.push(args);
        },
      }),
    } as unknown as import("mongodb").Db;
    const mails: { to: string; subject: string; url: string }[] = [];
    const service = createAccountAuth(
      db,
      memoryAdapter(store),
      async (to, subject, url) => {
        mails.push({ to, subject, url });
      },
    );
    async function call(path: string, body?: unknown, cookie?: string) {
      return service.handler(
        new Request("http://localhost:3000/api/auth/" + path, {
          method: body ? "POST" : "GET",
          headers: {
            origin: "http://localhost:3000",
            "content-type": "application/json",
            ...(cookie ? { cookie } : {}),
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
        }),
      );
    }
    const password = "isolated-password-12345";
    let response = await call("sign-up/email", {
      email: "person@example.com",
      password,
      name: "Person",
      termsAccepted: true,
      role: "ADMIN",
    });
    assert.equal(response.status, 200, await response.text());
    assert.equal(mails.length, 1);
    assert.equal(acceptances.length, 1);
    assert.equal((store.user[0] as { role: string }).role, "USER");
    assert.notEqual(
      (store.account[0] as { password: string }).password,
      password,
    );
    response = await call("sign-in/email", {
      email: "person@example.com",
      password,
    });
    assert.equal(response.status, 403);
    const verification = new URL(mails[0].url);
    response = await service.handler(new Request(verification));
    assert.ok([200, 302].includes(response.status));
    response = await call("sign-in/email", {
      email: "person@example.com",
      password,
    });
    assert.equal(response.status, 200);
    const cookie = response.headers
      .getSetCookie()
      .map((v) => v.split(";")[0])
      .join("; ");
    assert.match(cookie, /session_token/);
    response = await call("get-session", undefined, cookie);
    assert.ok((await response.json()).session);
    const context = await service.$context;
    await context.internalAdapter.deleteUserSessions(
      (store.user[0] as { id: string }).id,
    );
    response = await call("get-session", undefined, cookie);
    assert.equal(await response.json(), null);
    response = await call("sign-in/email", {
      email: "person@example.com",
      password,
    });
    const expiredCookie = response.headers
      .getSetCookie()
      .map((v) => v.split(";")[0])
      .join("; ");
    for (const row of store.session)
      (row as { expiresAt: Date }).expiresAt = new Date(0);
    response = await call("get-session", undefined, expiredCookie);
    assert.equal(await response.json(), null);
    store.rateLimit.length = 0;
    response = await call("request-password-reset", {
      email: "person@example.com",
      redirectTo: "/reset-password",
    });
    assert.equal(response.status, 200);
    const resetToken = new URL(mails[mails.length - 1].url).pathname
      .split("/")
      .pop();
    response = await call("reset-password", {
      token: resetToken,
      newPassword: "changed-isolated-password-12345",
    });
    assert.equal(response.status, 200);
    response = await call("reset-password", {
      token: resetToken,
      newPassword: "replayed-password-12345",
    });
    assert.notEqual(response.status, 200);
    store.rateLimit.length = 0;
    response = await call("sign-in/email", {
      email: "person@example.com",
      password: "changed-isolated-password-12345",
    });
    assert.equal(response.status, 200);
    for (const providerId of ["google", "twitter"]) {
      store.rateLimit.length = 0;
      const id = "oauth-" + providerId,
        email = providerId + "@example.com";
      store.user.push({
        ...(store.user[0] as object),
        id,
        email,
        emailVerified: true,
      });
      store.account.push({
        id: "account-" + id,
        userId: id,
        accountId: "immutable-" + providerId,
        providerId,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      const count: number = mails.length;
      const records: number = store.verification.length;
      response = await call("request-password-reset", {
        email,
        redirectTo: "/reset-password",
      });
      assert.equal(response.status, 200);
      assert.equal(mails.length, count);
      assert.equal(store.verification.length, records);
      response = await call("sign-in/email", { email, password });
      assert.equal(response.status, 401);
    }
    for (const path of [
      "link-social",
      "unlink-account",
      "set-password",
      "change-email",
    ]) {
      response = await call(path, {
        provider: "google",
        newPassword: password,
        email: "other@example.com",
      });
      assert.ok([403, 404].includes(response.status));
    }
    response = await call("sign-up/email", {
      email: "no-terms@example.com",
      password,
      name: "Person",
    });
    assert.equal(response.status, 400);
  } finally {
    for (const k of keys) {
      if (old[k] === undefined) delete process.env[k];
      else process.env[k] = old[k];
    }
  }
});

test("Google and X OAuth callbacks create and return accounts while rejecting provider conflicts", async () => {
  const { memoryAdapter } = await import("better-auth/adapters/memory");
  const { createAccountAuth } = await import("../src/lib/auth");
  const { generateKeyPairSync, sign } = await import("node:crypto");
  const config = {
    MONGODB_URI: "mongodb://isolated-test",
    BETTER_AUTH_SECRET: "isolated-oauth-testing-secret-at-least-32-characters",
    BETTER_AUTH_URL: "http://localhost:3000",
    GOOGLE_CLIENT_ID: "isolated-google-client",
    GOOGLE_CLIENT_SECRET: "isolated-google-secret",
    X_AUTH_CLIENT_ID: "isolated-x-client",
    X_AUTH_CLIENT_SECRET: "isolated-x-secret",
    BREVO_API_KEY: "isolated",
    EMAIL_FROM: "account@example.com",
  };
  const saved = Object.fromEntries(
    Object.keys(config).map((k) => [k, process.env[k]]),
  );
  const originalFetch = globalThis.fetch;
  Object.assign(process.env, config);
  try {
    const store: Record<string, unknown[]> = {
      user: [],
      account: [],
      session: [],
      verification: [],
      rateLimit: [],
    };
    const { db, tables } = onboardingDb();
    const service = createAccountAuth(db, memoryAdapter(store), async () => {});
    const { privateKey, publicKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
    });
    const jwk = {
      ...publicKey.export({ format: "jwk" }),
      kid: "isolated-key",
      alg: "RS256",
      use: "sig",
    };
    let currentEmail = "google@example.com",
      subject = "google-immutable-1",
      nonce: string | null = null;
    globalThis.fetch = async (input) => {
      const url = String(input);
      if (url === "https://www.googleapis.com/oauth2/v3/certs")
        return Response.json({ keys: [jwk] });
      if (url === "https://oauth2.googleapis.com/token") {
        const now = Math.floor(Date.now() / 1000);
        const head = Buffer.from(
            JSON.stringify({ alg: "RS256", kid: "isolated-key" }),
          ).toString("base64url"),
          payload = Buffer.from(
            JSON.stringify({
              iss: "https://accounts.google.com",
              aud: config.GOOGLE_CLIENT_ID,
              sub: subject,
              email: currentEmail,
              email_verified: true,
              name: "Isolated user",
              iat: now,
              exp: now + 3600,
              ...(nonce ? { nonce } : {}),
            }),
          ).toString("base64url");
        const unsigned = head + "." + payload;
        return Response.json({
          access_token: "isolated-google-token",
          token_type: "Bearer",
          expires_in: 3600,
          id_token:
            unsigned +
            "." +
            sign("RSA-SHA256", Buffer.from(unsigned), privateKey).toString(
              "base64url",
            ),
        });
      }
      if (url === "https://api.x.com/2/oauth2/token")
        return Response.json({
          access_token: "isolated-x-token",
          token_type: "Bearer",
          expires_in: 3600,
        });
      if (url.startsWith("https://api.x.com/2/users/me"))
        return Response.json({
          data: {
            id: subject,
            name: "Isolated X user",
            confirmed_email: currentEmail,
          },
        });
      throw Error("Unexpected transport endpoint: " + url);
    };
    async function flow(provider: "google" | "twitter", signup = true) {
      store.rateLimit.length = 0;
      const response = await service.handler(
        new Request("http://localhost:3000/api/auth/sign-in/social", {
          method: "POST",
          headers: {
            origin: "http://localhost:3000",
            "content-type": "application/json",
          },
          body: JSON.stringify({
            provider,
            requestSignUp: signup,
            termsAccepted: signup,
            callbackURL: "/dashboard",
            errorCallbackURL: "/auth/error",
          }),
        }),
      );
      assert.equal(response.status, 200);
      const body = await response.json();
      const url = new URL(body.url);
      nonce = url.searchParams.get("nonce");
      const cookie = response.headers
        .getSetCookie()
        .map((v) => v.split(";")[0])
        .join("; ");
      if (provider === "twitter") {
        const scopes = url.searchParams.get("scope") || "";
        assert.doesNotMatch(scopes, /tweet.write|media.write|offline.access/);
        assert.ok(url.searchParams.get("code_challenge"));
      }
      return service.handler(
        new Request(
          `http://localhost:3000/api/auth/callback/${provider}?code=isolated-code&state=${encodeURIComponent(url.searchParams.get("state")!)}`,
          { headers: { cookie } },
        ),
      );
    }
    for (const provider of ["google", "twitter"]) {
      const denied = await service.handler(
        new Request("http://localhost:3000/api/auth/sign-in/social", {
          method: "POST",
          headers: {
            origin: "http://localhost:3000",
            "content-type": "application/json",
          },
          body: JSON.stringify({
            provider,
            requestSignUp: true,
            callbackURL: "/dashboard",
          }),
        }),
      );
      assert.equal(denied.status, 400);
    }
    let result = await flow("google", false);
    assert.match(result.headers.get("location") || "", /error/);
    assert.equal(store.user.length, 0);
    result = await flow("google");
    assert.match(result.headers.get("location") || "", /\/dashboard/);
    assert.equal(store.user.length, 1);
    assert.equal(store.account.length, 1);
    assert.equal(tables.get("termsAcceptances")?.length, 1);
    result = await flow("google", false);
    assert.match(result.headers.get("location") || "", /\/dashboard/);
    assert.equal(store.user.length, 1);
    currentEmail = "x@example.com";
    subject = "12345";
    result = await flow("twitter");
    assert.match(result.headers.get("location") || "", /\/dashboard/);
    assert.equal(store.user.length, 2);
    result = await flow("twitter");
    assert.match(result.headers.get("location") || "", /\/dashboard/);
    assert.equal(store.user.length, 2);
    currentEmail = "google@example.com";
    subject = "99999";
    result = await flow("twitter");
    assert.match(result.headers.get("location") || "", /error/);
    assert.equal(store.user.length, 2);
    assert.equal(store.account.length, 2);
    currentEmail = "";
    subject = "12345";
    result = await flow("twitter");
    assert.match(result.headers.get("location") || "", /dashboard/);
    subject = "4321";
    result = await flow("twitter");
    assert.match(result.headers.get("location") || "", /auth\/x-onboarding/);
    assert.match(result.headers.get("set-cookie") || "", /HttpOnly/);
    assert.equal(store.user.length, 2);
    currentEmail = "x@example.com";
    subject = "conflicting-google-id";
    result = await flow("google");
    assert.match(result.headers.get("location") || "", /error/);
    assert.equal(store.account.length, 2);
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
