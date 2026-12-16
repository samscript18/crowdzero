import { test, expect } from "@playwright/test";
test.use({ baseURL: process.env.PUBLIC_TEST_URL || "http://localhost:3100" });
test("public product, documentation, legal and authentication pages render", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const path of [
    "/",
    "/about",
    "/features",
    "/features/reputation",
    "/features/consensus",
    "/features/exposure",
    "/features/proof",
    "/features/intelligence",
    "/how-it-works",
    "/integrations",
    "/developers",
    "/docs",
    "/methodology",
    "/faq",
    "/contact",
    "/privacy-policy",
    "/terms-of-service",
    "/cookie-policy",
    "/acceptable-use",
    "/disclaimer",
    "/data-sources",
    "/security",
    "/login",
    "/signup",
    "/forgot-password",
    "/reset-password",
    "/verify-email",
    "/auth/error",
  ]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page.locator("h1").first()).toBeVisible();
  }
  expect(errors).toEqual([]);
});
test("landing navigation and mobile layout remain usable", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Don’t just follow/ }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "How the platform works. These are illustrations, not live results.",
    ),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByLabel("Open navigation", { exact: true }).click();
  await page
    .getByRole("navigation", { name: "Mobile navigation" })
    .getByRole("link", { name: "Features", exact: true })
    .click();
  await expect(page).toHaveURL(/\/features$/);
});
test("unconfigured accounts fail closed and private APIs do not expose user data", async ({
  request,
}) => {
  for (const path of [
    "/api/user/following",
    "/api/user/watchlists",
    "/api/user/saved",
    "/api/user/notifications",
    "/api/administration/users",
    "/api/account/export",
  ]) {
    const response = await request.get(path);
    expect([400, 401, 403, 503]).toContain(response.status());
    expect(response.headers()["cache-control"]).toContain("no-store");
  }
});
test("legacy report URLs retain context and query parameters", async ({
  request,
}) => {
  const response = await request.get(
    "/reports/test-report?window=1D&assetId=123",
    { maxRedirects: 0 },
  );
  expect([307, 308]).toContain(response.status());
  expect(response.headers().location).toBe(
    "/dashboard/reports/test-report?window=1D&assetId=123",
  );
});

test("home exposes Telegram and FAQ sections on desktop and mobile", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Main navigation", exact: true })
    .getByRole("link", { name: "FAQ", exact: true })
    .click();
  await expect(page).toHaveURL(/\/#faq$/);
  const faq = page.getByRole("region", { name: "Your questions, answered." });
  await faq
    .locator("summary")
    .filter({ hasText: "Is the Telegram channel different from the bot?" })
    .click();
  await expect(
    faq.getByText(/The channel shares platform market alerts/),
  ).toBeVisible();
  const telegram = page.locator("#telegram");
  await expect(
    telegram.getByRole("link", { name: "Join the Telegram channel" }),
  ).toHaveAttribute("href", "https://t.me/crowdzeroalerts");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel("Open navigation", { exact: true }).click();
  await page
    .getByRole("navigation", { name: "Mobile navigation", exact: true })
    .getByRole("link", { name: "Telegram", exact: true })
    .click();
  await expect(page).toHaveURL(/\/#telegram$/);
  await expect(
    telegram.getByRole("heading", { name: /The market moves/ }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
