import { test, expect } from "@playwright/test";
test("X onboarding explains email verification and fails closed without browser state", async ({
  page,
  request,
}) => {
  await page.goto("/auth/x-onboarding");
  await expect(
    page.getByRole("heading", { name: "Complete your X account." }),
  ).toBeVisible();
  await expect(page.getByLabel("Email address")).toBeVisible();
  await page.getByLabel("Email address").fill("isolated@example.com");
  await page.getByRole("button", { name: "Send verification email" }).click();
  await expect(page.getByRole("status")).toContainText("Restart X sign-in");
  const incomplete = await request.get("/api/user/profile", {
    headers: { cookie: "crowdzero_x_onboarding=" + "a".repeat(64) },
  });
  expect(incomplete.status()).toBe(401);
  const response = await request.get(
    "/api/auth/x-onboarding?token=" + "a".repeat(64),
  );
  expect(response.status()).toBe(400);
  expect(response.headers()["cache-control"]).toContain("no-store");
});
test("production source distribution remains blocked without configured grants", async ({
  request,
}) => {
  test.skip(
    process.env.CENTAUR_TEST_ANALYTICS === "true",
    "Use licensed analytics regression configuration instead",
  );
  for (const path of ["/api/v1/overview", "/api/cards/blocked-report"]) {
    const response = await request.get(path);
    expect(response.status()).toBe(403);
    expect(response.headers()["cache-control"]).toContain("no-store");
    expect(await response.text()).not.toMatch(
      /mongodb|bearer|password|secret/i,
    );
  }
});
test("health endpoints reveal only status and never provider credentials", async ({
  request,
}) => {
  const live = await request.get("/api/health");
  expect(live.status()).toBe(200);
  expect(await live.json()).toEqual({ status: "ok" });
  const ready = await request.get("/api/health?ready=1");
  expect([200, 503]).toContain(ready.status());
  expect(["ready", "not_ready"]).toContain((await ready.json()).status);
  expect(ready.headers()["cache-control"]).toBe("no-store");
});
