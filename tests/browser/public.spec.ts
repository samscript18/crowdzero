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
    page.getByText("Product illustration · no simulated market findings"),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page
    .getByRole("link", { name: "Features", exact: true })
    .first()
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
