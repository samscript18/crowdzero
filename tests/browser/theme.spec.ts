import { test, expect } from "@playwright/test";

test("public dark mode covers the page, survives navigation and persists after reload", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && /hydrat/i.test(message.text()))
      errors.push(message.text());
  });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect
    .poll(async () => {
      const color = await page
        .locator(".public-site")
        .evaluate((el) => getComputedStyle(el).backgroundColor);
      return color
        .match(/\d+/g)!
        .slice(0, 3)
        .every((value) => Number(value) < 70);
    })
    .toBe(true);
  await page
    .locator(".public-auth-actions")
    .getByRole("link", { name: "Login", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Welcome back." }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect
    .poll(async () => {
      const color = await page
        .getByLabel("Email", { exact: true })
        .evaluate((el) => getComputedStyle(el).backgroundColor);
      return color
        .match(/\d+/g)!
        .slice(0, 3)
        .every((value) => Number(value) < 80);
    })
    .toBe(true);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Switch to light mode" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  expect(errors).toEqual([]);
});

test("system preference works and mobile theme controls stay usable", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await expect(
      page.getByRole("button", { name: "Switch to light mode" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Switch to light mode" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.getByRole("button", { name: "Switch to dark mode" }).click();
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(
    await page
      .locator(".hero-evidence")
      .evaluate((el) => getComputedStyle(el).animationName),
  ).toBe("none");
});
