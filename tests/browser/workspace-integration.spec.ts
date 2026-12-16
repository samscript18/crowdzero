import { test, expect } from "@playwright/test";
import { MongoClient, ObjectId } from "mongodb";
import { hashPassword } from "better-auth/crypto";

const personal = [
  "following",
  "watchlist",
  "my-exposure",
  "saved",
  "notifications",
  "alerts",
  "settings",
  "account",
];
const analytical = [
  "",
  "traders",
  "consensus",
  "exposure",
  "proof",
  "reports",
  "methodology",
  "integrations",
  "source-status",
];

test("guest routes retain the original shared shell and intended destination", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const route of [...analytical, ...personal]) {
    await page.goto("/dashboard" + (route ? "/" + route : ""));
    await expect(page.locator("aside.sidebar")).toHaveCount(1);
    await expect(page.locator("header.topbar")).toHaveCount(1);
    await expect(
      page.getByRole("navigation", { name: "Personal Workspace" }),
    ).toHaveCount(1);
    await expect(
      page.locator("header").getByRole("link", { name: "Login", exact: true }),
    ).toBeVisible();
    await expect(
      page
        .locator("header")
        .getByRole("link", { name: "Sign Up", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("Your intelligence workspace", { exact: true }),
    ).toHaveCount(0);
    if (personal.includes(route)) {
      await expect(
        page.getByRole("heading", {
          name: "Sign in to your personal workspace",
        }),
      ).toBeVisible();
      await expect(
        page
          .locator("header")
          .getByRole("link", { name: "Login", exact: true }),
      ).toHaveAttribute(
        "href",
        "/login?next=" + encodeURIComponent("/dashboard/" + route),
      );
    }
  }
  await page.goto("/dashboard/watchlist?view=mine");
  await page
    .locator("header")
    .getByRole("link", { name: "Sign Up", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: "Sign in", exact: true }),
  ).toHaveAttribute(
    "href",
    "/login?next=%2Fdashboard%2Fwatchlist%3Fview%3Dmine",
  );
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/dashboard");
    await expect(
      page.locator("header").getByRole("link", { name: "Login", exact: true }),
    ).toBeVisible();
    await expect(
      page
        .locator("header")
        .getByRole("link", { name: "Sign Up", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.getByRole("button", { name: "Switch to dark mode" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.getByRole("button", { name: "Switch to light mode" }).click();
    await page.screenshot({
      path: `/private/tmp/crowdzero-workspace-${width}.png`,
      fullPage: true,
    });
    if (width < 850) {
      await page.getByRole("button", { name: "Open navigation" }).click();
      await page
        .getByRole("navigation", { name: "Personal Workspace" })
        .getByRole("link", { name: "Alert Preferences" })
        .click();
      await expect(page.locator("h1")).toHaveText("Alert Preferences");
      await expect(page.locator("aside")).not.toHaveClass(/open/);
    }
  }
  for (const path of ["/", "/login", "/privacy-policy", "/admin"]) {
    await page.goto(path);
    await expect(page.locator("aside.sidebar")).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test("restricted analytics show unavailable measurements instead of zero", async ({
  page,
}) => {
  test.skip(
    process.env.WORKSPACE_ISOLATED_DB !== "true",
    "Requires isolated server without distribution grants",
  );
  await page.goto("/dashboard");
  await expect(
    page
      .locator(".status-strip:visible")
      .getByText("Analytical access is restricted.", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".stat-value")).toHaveText(["—", "—", "—", "—"]);
});

test("authenticated personal routes, account identity, unread count and logout share the shell", async ({
  page,
}) => {
  test.skip(
    process.env.WORKSPACE_ISOLATED_DB !== "true",
    "Uses only the disposable local MongoDB fixture",
  );
  const client = await new MongoClient("mongodb://127.0.0.1:27028").connect();
  const db = client.db("crowdzero_workspace_test");
  const id = new ObjectId(),
    account = new ObjectId();
  const email = `workspace-${id}@example.test`,
    password = "Isolated-test-password-123";
  try {
    await db.collection("user").insertOne({
      _id: id,
      name: "Workspace Tester",
      email,
      emailVerified: true,
      role: "USER",
      suspended: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await db.collection("account").insertOne({
      _id: account,
      userId: id,
      accountId: id.toHexString(),
      providerId: "credential",
      password: await hashPassword(password),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await db
      .collection("termsAcceptances")
      .insertOne({ userId: id.toHexString(), version: "2026-12-16" });
    await db.collection("personal_notifications").insertOne({
      userId: id.toHexString(),
      id: "fixture-security",
      title: "Isolated account notice",
      kind: "security",
      inApp: true,
      readAt: null,
    });
    await page.goto("/login?next=%2Fdashboard%2Fnotifications");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.locator('input[name="password"]').fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard\/notifications$/);
    await expect(
      page.getByRole("link", { name: "Notifications, 1 unread", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Isolated account notice" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Mark all read" }).click();
    await expect(
      page.getByRole("link", { name: "Notifications, 0 unread", exact: true }),
    ).toBeVisible();
    for (const route of personal) {
      await page.goto("/dashboard/" + route);
      await expect(page.locator("header.topbar")).toHaveCount(1);
      await expect(
        page.getByLabel("Account menu for Workspace Tester"),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", {
          name: "Sign in to your personal workspace",
        }),
      ).toHaveCount(0);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    await page.getByLabel("Display name").fill("Updated Tester");
    await page
      .getByRole("button", { name: "Save profile", exact: true })
      .click();
    await expect(
      page.getByLabel("Account menu for Updated Tester"),
    ).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByLabel("Account menu for Updated Tester").click();
    await expect(
      page.getByRole("link", { name: "Account settings", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(
      page.locator("header").getByRole("link", { name: "Login", exact: true }),
    ).toBeVisible();
    expect((await page.request.get("/api/user/profile")).status()).toBe(401);
  } finally {
    for (const name of [
      "termsAcceptances",
      "personal_notifications",
      "session",
      "account",
    ])
      await db
        .collection(name)
        .deleteMany({ userId: { $in: [id, id.toHexString()] } });
    await db.collection("user").deleteOne({ _id: id });
    await client.close();
  }
});

test("signup acceptance gates email and provider signup and stays outside the workspace", async ({
  page,
}) => {
  await page.goto("/signup");
  const consent = page.getByRole("checkbox");
  for (const name of [
    "Continue with Google",
    "Continue with X",
    "Create account",
  ]) {
    await expect(
      page.getByRole("button", { name, exact: true }),
    ).toBeDisabled();
  }
  await consent.check();
  await expect(
    page.getByRole("button", { name: "Continue with Google", exact: true }),
  ).toBeEnabled();
  await page.route("**/api/auth/sign-in/social", async (route) => {
    expect(route.request().postDataJSON()).toMatchObject({
      requestSignUp: true,
      termsAccepted: true,
      newUserCallbackURL: "/dashboard",
    });
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      body: '{"message":"isolated fixture"}',
    });
  });
  await page
    .getByRole("button", { name: "Continue with Google", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("unavailable");
  await consent.uncheck();
  await expect(
    page.getByRole("button", { name: "Continue with X", exact: true }),
  ).toBeDisabled();
  await page.goto("/login");
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await page.goto("/dashboard/settings");
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(page.getByText(/accept.*terms/i)).toHaveCount(0);
});
