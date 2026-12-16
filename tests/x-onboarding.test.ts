import test from "node:test";
import assert from "node:assert/strict";
import { memoryAdapter } from "better-auth/adapters/memory";
import { createAccountAuth } from "../src/lib/auth";
import {
  issueXOnboarding,
  createXOnboardingHandler,
} from "../src/lib/x-onboarding";
import { onboardingDb } from "./helpers/onboarding-db";
test("email-less X onboarding binds browser and immutable identity, verifies ownership, and cannot create passwords", async () => {
  const before = { ...process.env };
  Object.assign(process.env, {
    BETTER_AUTH_URL: "http://localhost:3000",
    BETTER_AUTH_SECRET: "isolated-onboarding-secret-12345678901234567890",
  });
  try {
    const { db, tables } = onboardingDb();
    const store: Record<string, any[]> = {
      user: [],
      account: [],
      session: [],
      verification: [],
    };
    const service = createAccountAuth(db, memoryAdapter(store), async () => {});
    const context = await service.$context;
    const mail: { to: string; url: string }[] = [];
    const handle = createXOnboardingHandler(
      db,
      context,
      async (to, _subject, url) => {
        mail.push({ to, url });
      },
    );
    const begin = async (id = "1234") => {
      const response = await issueXOnboarding(db, {
        id,
        name: "X identity",
        signupTermsAccepted: true,
      });
      return response.headers.get("set-cookie")!.split(";")[0];
    };
    const submit = (cookie: string, email = "real@example.com") =>
      handle(
        new Request("http://localhost:3000/api/auth/x-onboarding", {
          method: "POST",
          headers: {
            origin: "http://localhost:3000",
            cookie,
            "content-type": "application/json",
          },
          body: JSON.stringify({ email }),
        }),
      );
    const cookie = await begin();
    assert.equal(store.user.length, 0);
    assert.equal((await submit(cookie)).status, 200);
    assert.equal(mail.length, 1);
    assert.equal(store.user.length, 0);
    assert.equal(store.session.length, 0);
    const verification = mail[0].url;
    assert.equal((await handle(new Request(verification))).status, 400);
    assert.equal(store.user.length, 0);
    const wrongCookie = await begin("5678");
    assert.equal(
      (
        await handle(
          new Request(verification, { headers: { cookie: wrongCookie } }),
        )
      ).status,
      400,
    );
    const result = await handle(
      new Request(verification, { headers: { cookie } }),
    );
    assert.equal(result.status, 303);
    assert.equal(store.user.length, 1);
    assert.equal(tables.get("termsAcceptances")?.[0].userId, store.user[0].id);
    assert.equal(store.user[0].email, "real@example.com");
    assert.equal(store.user[0].emailVerified, true);
    assert.equal(store.user[0].role, "USER");
    assert.equal(store.account[0].providerId, "twitter");
    assert.equal(store.account[0].accountId, "1234");
    assert.equal(store.account[0].password, undefined);
    assert.equal(store.session.length, 0);
    assert.equal(
      (await handle(new Request(verification, { headers: { cookie } }))).status,
      400,
    );
    assert.equal(
      await context.internalAdapter.createVerificationValue({
        identifier: "reset-password:blocked",
        value: store.user[0].id,
        expiresAt: new Date(Date.now() + 60000),
      }),
      null,
    );
    const duplicateCookie = await begin("9999");
    const messages = mail.length;
    assert.equal((await submit(duplicateCookie)).status, 200);
    assert.equal(mail.length, messages);
    assert.equal(store.user.length, 1);
    for (const [providerId, id] of [
      ["credential", "8001"],
      ["google", "8002"],
    ]) {
      const address = providerId + "@example.com";
      const userId = "existing-" + providerId;
      store.user.push({ ...store.user[0], id: userId, email: address });
      store.account.push({
        id: "account-" + userId,
        userId,
        providerId,
        accountId: providerId === "credential" ? userId : "immutable-google",
      });
      const pending = await begin(id);
      const count: number = mail.length,
        accounts: number = store.account.length;
      assert.equal((await submit(pending, address)).status, 200);
      assert.equal(mail.length, count);
      assert.equal(store.account.length, accounts);
    }
    const raced = await begin("8003");
    await submit(raced, "raced@example.com");
    const racedUrl = mail[mail.length - 1].url;
    store.user.push({
      ...store.user[0],
      id: "registration-race",
      email: "raced@example.com",
    });
    const accountCount = store.account.length;
    assert.equal(
      (await handle(new Request(racedUrl, { headers: { cookie: raced } })))
        .status,
      409,
    );
    assert.equal(store.account.length, accountCount);
    const expiredCookie = await begin("8888");
    tables.get("xOnboarding")!.find((r) => r.accountId === "8888")!.expiresAt =
      new Date(0);
    assert.equal((await submit(expiredCookie, "new@example.com")).status, 400);
    for (let i = 0; i < 5; i++)
      await submit(duplicateCookie, "real@example.com");
    assert.equal(
      (await submit(duplicateCookie, "other@example.com")).status,
      400,
    );
  } finally {
    for (const key of Object.keys(process.env))
      if (!(key in before)) delete process.env[key];
    Object.assign(process.env, before);
  }
});
