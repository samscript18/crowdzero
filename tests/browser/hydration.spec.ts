import { test, expect } from "@playwright/test";

test("public pages hydrate without mismatches when client chunks arrive late", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      /hydrat|didn't match|server rendered/i.test(message.text())
    )
      errors.push(message.text());
  });
  await page.route("**/_next/**/*.js", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 180));
    await route.continue();
  });
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(
    page.getByRole("heading", { name: /Don’t just follow/ }),
  ).toBeVisible();
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect(
    page.getByRole("heading", { name: /Make your next question/ }),
  ).toBeVisible();
  await page.evaluate(() => scrollTo(0, 0));
  await page
    .locator(".public-auth-actions")
    .getByRole("link", { name: "Login", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Welcome back." }),
  ).toBeVisible();
  await page.goto("/features", { waitUntil: "networkidle" });
  await expect(
    page.getByRole("heading", {
      name: "Five tools. A clearer market picture.",
    }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
