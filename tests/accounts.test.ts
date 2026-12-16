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
  assert.match(observed, /confirmed_email/);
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
