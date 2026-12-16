import { test, expect, type Locator } from "@playwright/test";
import { MongoClient, ObjectId } from "mongodb";
import { hashPassword } from "better-auth/crypto";
import { exposure } from "../../src/lib/engines";
import { emptyRaw, type Analysis } from "../../src/lib/types";

async function textContrast(locator: Locator) {
  return locator.evaluate((element) => {
    const style = getComputedStyle(element);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d")!;
    function luminance(color: string) {
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
      const [rr, gg, bb] = [r, g, b].map((v) => {
        const n = v / 255;
        return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
      });
      return rr * 0.2126 + gg * 0.7152 + bb * 0.0722;
    }
    const a = luminance(style.color),
      b = luminance(style.backgroundColor);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
}

test.describe("isolated workspace visual fixtures", () => {
  test.skip(
    process.env.WORKSPACE_POLISH_FIXTURES !== "true",
    "Requires the disposable local fixture server",
  );
  let client: MongoClient;
  const dbName = "crowdzero_polish_fixture";
  const email = "polish@example.test",
    password = "Isolated-polish-password-123";
  test.beforeAll(async () => {
    client = await new MongoClient("mongodb://127.0.0.1:27028").connect();
    const db = client.db(dbName);
    await db.dropDatabase();
    const id = new ObjectId();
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
      _id: new ObjectId(),
      userId: id,
      accountId: id.toHexString(),
      providerId: "credential",
      password: await hashPassword(password),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const traders = Array.from({ length: 25 }, (_, i) => ({
      id: i + 1,
      name: `Fixture Trader ${String(i + 1).padStart(2, "0")}`,
      slug: null,
      avatarUrl: `https://images.example.test/trader-${i + 1}.svg`,
      source: { handle: `fixture${i + 1}` },
    }));
    const assets = Array.from({ length: 25 }, (_, i) => ({
      id: i + 1,
      name: `Fixture Asset ${i + 1}`,
      symbol: `F${i + 1}`,
      resolvedAssetClass: "crypto",
      theme: `Fixture theme ${Math.ceil((i + 1) / 5)}`,
      logoUrl: `https://images.example.test/asset-${i + 1}.svg`,
    }));
    const a: Analysis = {
      raw: {
        ...emptyRaw(),
        syncedAt: new Date().toISOString(),
        traders: traders.map(({ avatarUrl, ...t }) => t),
        assets: assets.map(({ logoUrl, ...a }) => a),
      },
      window: "7D",
      reputations: traders.map((t) => ({
        traderId: t.id,
        score: 98.0095824282385,
        verified: true,
        calls: 60,
        integrity: 100,
        history: [],
        specialists: [],
        consistency: 50,
      })),
      consensus: assets.map((a) => ({
        assetId: a.id,
        raw: 60,
        weighted: 70,
        smart: 65,
        smartNet: 1,
        gap: 10,
        traders: 25,
        longs: 15,
        shorts: 10,
        verifiedLong: 15,
        verifiedShort: 10,
        crux: null,
        theses: [],
      })),
      exposure: [],
      correlations: [],
      findings: Array.from({ length: 25 }, (_, i) => ({
        id: `fixture-report-${String(i + 1).padStart(2, "0")}`,
        kind: "divergence" as const,
        title: `Fixture market report ${i + 1}`,
        summary:
          "Isolated browser evidence. No live market data is used in this fixture.",
        traderIds: [1, 2],
        assetId: 1,
        severity: 20,
        at: new Date().toISOString(),
      })),
      proof: [],
      calibration: [],
      alerts: [],
      snapshots: [],
    };
    a.raw.openPositions = traders.map((t, i) => ({
      id: i + 1,
      traderId: t.id,
      assetId: i + 1,
      direction: i % 3 === 0 ? "short" : "long",
      openAt: new Date().toISOString(),
      openPrice: 100,
      currentPrice: 110,
      currentReturnPercentage: 10,
    }));
    a.exposure = exposure(a.raw, a.reputations);
    await db
      .collection("metadata")
      .insertOne({ _id: "sync" as never, syncedAt: a.raw.syncedAt });
    await db.collection("traders").insertMany(traders);
    await db.collection("assets").insertMany(assets);
    for (const window of ["1D", "7D", "30D"])
      await db
        .collection("analysis")
        .insertOne({ _id: window as never, value: { ...a, window } });
    await db
      .collection("personal_following")
      .insertMany(
        traders.map((t) => ({ userId: id.toHexString(), id: String(t.id) })),
      );
    await db.collection("personal_saved").insertMany(
      a.findings.map((f) => ({
        userId: id.toHexString(),
        id: f.id,
        context: { title: f.title, summary: f.summary },
      })),
    );
    await db.collection("personal_watchlists").insertMany(
      Array.from({ length: 14 }, (_, i) => ({
        userId: id.toHexString(),
        id: `list-${String(i).padStart(2, "0")}`,
        name: `Research list ${i + 1}`,
        entries: [{ type: "trader", id: "1" }],
      })),
    );
    await db.collection("personal_notifications").insertMany(
      Array.from({ length: 15 }, (_, i) => ({
        userId: id.toHexString(),
        id: `notice-${String(i).padStart(2, "0")}`,
        title: `Account update ${i + 1}`,
        summary: "A saved update for your research.",
        kind: "security",
        readAt: null,
        inApp: true,
      })),
    );
  });
  test.afterAll(async () => {
    if (client) {
      await client.db(dbName).dropDatabase();
      await client.close();
    }
  });
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("https://images.example.test/**", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" rx="32" fill="#45672e"/><circle cx="32" cy="25" r="10" fill="#c6eb8d"/><path d="M12 60Q32 25 52 60" fill="#c6eb8d"/></svg>',
      }),
    );
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.locator('input[name="password"]').fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
  });
  test("notification pagination survives refresh and shows explicit local times", async ({
    page,
  }) => {
    await page.route("**/api/user/notifications?**", (route) => {
      const second = new URL(route.request().url()).searchParams.has("cursor");
      return route.fulfill({
        json: {
          rows: [
            {
              id: second ? "second" : "first",
              title: second ? "Second page notice" : "First page notice",
              createdAt: "2026-12-16T14:00:00Z",
            },
          ],
          next: second ? null : "first",
          total: 13,
          unread: 13,
        },
      });
    });
    await page.clock.install();
    await page.goto("/dashboard/notifications");
    await expect(
      page.getByRole("heading", { name: "First page notice" }),
    ).toBeVisible();
    await expect(page.locator(".inbox-time")).toHaveText(
      /\d+:\d{2}\s[ap]m\s.+/i,
    );
    await page.getByRole("button", { name: "Next notifications page" }).click();
    await expect(
      page.getByRole("heading", { name: "Second page notice" }),
    ).toBeVisible();
    await expect(page.locator(".pagination .page-number")).toHaveText("2 / 2");
    await page.clock.fastForward(60000);
    await expect(
      page.getByRole("heading", { name: "Second page notice" }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Previous notifications page" })
      .click();
    await expect(
      page.getByRole("heading", { name: "First page notice" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Next notifications page" }).click();
    await page.getByRole("button", { name: /^Unread/ }).click();
    await expect(
      page.getByRole("heading", { name: "First page notice" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Previous notifications page" }),
    ).toBeDisabled();
  });
  test("Telegram actions match the verified connection state", async ({
    page,
  }) => {
    let connected = true;
    await page.route("**/api/user/profile**", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        json: { ...(await response.json()), telegramConnected: connected },
      });
    });
    await page.route("**/api/account/telegram-disconnect", (route) => {
      connected = false;
      return route.fulfill({ json: { ok: true } });
    });
    await page.goto("/dashboard/settings#account-connections");
    const section = page.locator("#account-connections");
    await expect(section.getByRole("status")).toHaveText("Connected");
    await expect(
      section.getByRole("button", { name: "Connect Telegram", exact: true }),
    ).toHaveCount(0);
    await section
      .getByRole("button", { name: "Disconnect Telegram", exact: true })
      .click();
    await expect(section.getByRole("status")).toHaveText("Not connected");
    await expect(
      section.getByRole("button", { name: "Connect Telegram", exact: true }),
    ).toBeEnabled();
    await expect(
      section.getByRole("button", { name: "Disconnect Telegram", exact: true }),
    ).toHaveCount(0);
  });
  test("Telegram connect shows progress and recovers from a failed request", async ({
    page,
  }) => {
    await page.route("**/api/user/profile**", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        json: { ...(await response.json()), telegramConnected: false },
      });
    });
    let release!: () => void;
    const ready = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/api/account/telegram-link", async (route) => {
      await ready;
      await route.fulfill({
        status: 503,
        json: {
          error: "Telegram connection is unavailable. Please try again later.",
        },
      });
    });
    await page.goto("/dashboard/settings#account-connections");
    await page
      .getByRole("button", { name: "Connect Telegram", exact: true })
      .click();
    const connecting = page.getByRole("button", {
      name: "Connecting…",
      exact: true,
    });
    try {
      await expect(connecting).toBeDisabled();
      await expect(connecting).toHaveAttribute("aria-busy", "true");
    } finally {
      release();
    }
    await expect(
      page.getByRole("button", { name: "Connect Telegram", exact: true }),
    ).toBeEnabled();
    await expect(
      page.getByText(
        "Telegram connection is unavailable. Please try again later.",
        { exact: true },
      ),
    ).toBeVisible();
  });
  for (const surface of ["list", "profile", "picker"] as const) {
    test(`follow responds before the server saves on ${surface}`, async ({
      page,
    }) => {
      let release: () => void = () => {};
      const save = new Promise<void>((resolve) => {
        release = resolve;
      });
      let writes = 0;
      await page.route("**/api/user/following**", async (route) => {
        if (route.request().method() === "GET") {
          await route.fulfill({ json: { rows: [], next: null } });
          return;
        }
        writes++;
        await save;
        await route.fulfill({ json: { ok: true } });
      });
      await page.goto(
        surface === "profile"
          ? "/dashboard/traders/1"
          : surface === "picker"
            ? "/dashboard/exposure"
            : "/dashboard/traders",
      );
      if (surface === "picker")
        await page.getByRole("button", { name: /My follows/ }).click();
      const control =
        surface === "profile"
          ? page.getByRole("button", { name: "Follow trader", exact: true })
          : surface === "picker"
            ? page.locator(".follow-chip").first()
            : page.getByRole("button", {
                name: "Follow Fixture Trader 01",
                exact: true,
              });
      await expect(control).toBeEnabled();
      await control.click();
      await expect(control).toHaveAttribute("aria-pressed", "true");
      await expect(control).toHaveAttribute("aria-busy", "true");
      await expect(control).toBeDisabled();
      if (surface === "picker") await expect(control).toContainText("Saving");
      else await expect(control).toContainText("Following…");
      expect(writes).toBe(1);
      release();
      await expect(control).toBeEnabled();
      await expect(control).toHaveAttribute("aria-pressed", "true");
      await expect(control).toHaveAttribute("aria-busy", "false");
    });
  }
  test("concurrent follows preserve successes when another save fails", async ({
    page,
  }) => {
    let finishFirst: () => void = () => {};
    let finishSecond: () => void = () => {};
    const first = new Promise<void>((resolve) => {
      finishFirst = resolve;
    });
    const second = new Promise<void>((resolve) => {
      finishSecond = resolve;
    });
    await page.route("**/api/user/following**", async (route) => {
      if (route.request().method() === "GET") {
        await route.fulfill({ json: { rows: [], next: null } });
        return;
      }
      const { id } = route.request().postDataJSON();
      await (id === "1" ? first : second);
      await route.fulfill({
        status: id === "1" ? 500 : 200,
        json: id === "1" ? { error: "Test failure" } : { ok: true },
      });
    });
    await page.goto("/dashboard/traders");
    const a = page.getByRole("button", {
      name: "Follow Fixture Trader 01",
      exact: true,
    });
    const b = page.getByRole("button", {
      name: "Follow Fixture Trader 02",
      exact: true,
    });
    await expect(a).toBeEnabled();
    await a.click();
    await b.click();
    await expect(a).toHaveAttribute("aria-pressed", "true");
    await expect(b).toHaveAttribute("aria-pressed", "true");
    finishSecond();
    await expect(b).toBeEnabled();
    finishFirst();
    await expect(a).toBeEnabled();
    await expect(a).toHaveAttribute("aria-pressed", "false");
    await expect(b).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("alert")).toContainText(
      "previous follow setting has been restored",
    );
  });
  test("header account cluster stays compact across themes and mobile", async ({
    page,
  }) => {
    for (const theme of ["light", "dark"]) {
      await page.evaluate((t) => {
        localStorage.setItem("crowdzero:theme", t);
        document.documentElement.dataset.theme = t;
      }, theme);
      await page.reload();
      await page.setViewportSize({ width: 1440, height: 1000 });
      const trigger = page.getByLabel("Account menu for Workspace Tester");
      await expect(trigger).toBeVisible();
      await expect(page.locator(".notification-count")).toHaveText("15");
      await expect(page.locator("header .logout-button")).toHaveCount(0);
      await page.screenshot({
        path: `/private/tmp/crowdzero-header-${theme}.png`,
        animations: "disabled",
      });
      await trigger.click();
      await expect(
        page.getByRole("link", { name: "Account settings", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Sign out", exact: true }),
      ).toBeVisible();
      // Verify actual paint order, not only computed z-index values.
      await expect
        .poll(() =>
          page.locator(".account-menu").evaluate((menu) => {
            const content = document.querySelector(".content")!;
            const rect = menu.getBoundingClientRect();
            return Array.from(content.querySelectorAll("*"))
              .filter((el) => {
                const r = el.getBoundingClientRect();
                return (
                  r.width > 0 &&
                  r.height > 0 &&
                  r.left < rect.right &&
                  r.right > rect.left &&
                  r.top < rect.bottom &&
                  r.bottom > rect.top
                );
              })
              .every((el) => {
                const r = el.getBoundingClientRect();
                const x =
                  (Math.max(r.left, rect.left) +
                    Math.min(r.right, rect.right)) /
                  2;
                const y =
                  (Math.max(r.top, rect.top) +
                    Math.min(r.bottom, rect.bottom)) /
                  2;
                return menu.contains(document.elementFromPoint(x, y));
              });
          }),
        )
        .toBe(true);

      await page.screenshot({
        path: `/private/tmp/crowdzero-header-menu-${theme}.png`,
        animations: "disabled",
      });
      await page.keyboard.press("Escape");
      await expect(page.locator(".account-dropdown")).not.toHaveAttribute(
        "open",
        "",
      );
      await page.setViewportSize({ width: 320, height: 844 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await trigger.click();
      await expect(
        page.getByRole("button", { name: "Sign out", exact: true }),
      ).toBeVisible();
      await page.screenshot({
        path: `/private/tmp/crowdzero-header-mobile-${theme}.png`,
        animations: "disabled",
      });
      await page.keyboard.press("Escape");
    }
    await page.getByLabel("Account menu for Workspace Tester").click();
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
  });
  test("personal empty collections have a designed next step", async ({
    page,
  }) => {
    await page.route("**/api/user/*", async (route) => {
      const resource = new URL(route.request().url()).pathname.split("/").pop();
      if (
        ["following", "saved", "watchlists", "notifications"].includes(
          resource || "",
        )
      )
        return route.fulfill({ json: { rows: [], next: null, unread: 0 } });
      if (resource === "exposure")
        return route.fulfill({ json: { followedTraders: 0, themes: [] } });
      await route.continue();
    });
    for (const theme of ["light", "dark"]) {
      await page.evaluate((t) => {
        localStorage.setItem("crowdzero:theme", t);
        document.documentElement.dataset.theme = t;
      }, theme);
      for (const path of [
        "following",
        "watchlist",
        "saved",
        "notifications",
        "my-exposure",
      ]) {
        await page.goto("/dashboard/" + path);
        const empty = page.locator(".personal-workspace .empty");
        await expect(empty).toBeVisible();
        await expect(empty.locator("h3")).not.toBeEmpty();
        await expect(empty.getByRole("link")).toBeVisible();
        await page.setViewportSize({ width: 390, height: 844 });
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        await page.screenshot({
          path: `/private/tmp/crowdzero-empty-${path}-${theme}.png`,
          fullPage: true,
          animations: "disabled",
        });
        await page.setViewportSize({ width: 1440, height: 1000 });
      }
    }
  });
  test("images, analytics pagination, saved report status and back navigation", async ({
    page,
  }) => {
    await page.goto("/dashboard/traders");
    await expect(page.locator("tbody tr")).toHaveCount(12);
    await expect(
      page.getByRole("img", { name: "Fixture Trader 01", exact: true }),
    ).toBeVisible();
    await expect
      .poll(() =>
        page
          .getByRole("img", { name: "Fixture Trader 01", exact: true })
          .evaluate((el) => (el as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0);
    await page.getByRole("button", { name: "Next traders page" }).click();
    await expect(page.locator(".pagination-summary")).toHaveText(
      "13–24 of 25 traders",
    );
    await page.getByRole("button", { name: "Next traders page" }).click();
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await page.getByRole("button", { name: "Next traders page" }).isDisabled();
    await page
      .getByRole("textbox", { name: "Search traders", exact: true })
      .fill("Fixture Trader 01");
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await expect(page.locator("tbody")).toContainText("Fixture Trader 01");
    await page.goto("/dashboard/consensus");
    await expect(page.locator("tbody tr")).toHaveCount(12);
    await expect(
      page.getByRole("img", { name: "F1", exact: true }),
    ).toBeVisible();
    await page.goto("/dashboard/reports");
    await expect(page.locator(".report-card")).toHaveCount(12);
    await page.getByRole("button", { name: "Next reports page" }).click();
    await expect(page.locator(".pagination-summary")).toHaveText(
      "13–24 of 25 reports",
    );
    await page.goto("/dashboard/saved");
    await expect(page.locator(".personal-row")).toHaveCount(12);
    await page.getByRole("link", { name: "Open saved report" }).first().click();
    await expect(
      page.getByRole("button", { name: "Saved to your reports" }),
    ).toBeDisabled();
    await expect(
      page.getByRole("button", { name: "Save report", exact: true }),
    ).toHaveCount(0);
    await page.getByRole("link", { name: "Back to saved reports" }).click();
    await expect(page).toHaveURL(/\/dashboard\/saved/);
    await page.getByRole("button", { name: "Next saved reports page" }).click();
    await expect(page.locator(".personal-row")).toHaveCount(12);
    await page.getByRole("button", { name: "Next saved reports page" }).click();
    await expect(page.locator(".personal-row")).toHaveCount(1);
    await page
      .getByRole("button", { name: "Previous saved reports page" })
      .click();
    await expect(page.locator(".personal-row")).toHaveCount(12);
  });
  test("personal cards, forms, theme contrast and mobile layout", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    for (const theme of ["light", "dark"]) {
      await page.evaluate((t) => {
        localStorage.setItem("crowdzero:theme", t);
        document.documentElement.dataset.theme = t;
      }, theme);
      for (const path of [
        "following",
        "watchlist",
        "my-exposure",
        "saved",
        "notifications",
        "alerts",
        "settings",
        "reports",
        "integrations",
      ]) {
        await page.goto("/dashboard/" + path);
        await expect(page.locator("h1").first()).toBeVisible();
        await expect(page.locator(".skeleton-grid")).toHaveCount(0);
        if (path === "alerts") {
          const button = page.getByRole("button", { name: "Save preferences" });
          await expect(button).toBeVisible();
          await button.hover();
          await expect
            .poll(() => textContrast(button))
            .toBeGreaterThanOrEqual(4.5);
          await page.mouse.move(0, 0);
        }
        if (path === "settings")
          await expect(
            page.getByRole("button", { name: "Save profile" }),
          ).toBeVisible();
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        if (path === "following") {
          await expect(page.locator(".follow-metrics dd").first()).toHaveText(
            "98",
          );
          await expect(page.locator("body")).not.toContainText("98.0095824");
        }
        if (path === "my-exposure")
          await expect(page.locator(".risk-metrics").first()).toBeVisible();
        if (path === "integrations") {
          const colors = await page
            .locator(".code-block")
            .first()
            .evaluate((el) => ({
              bg: getComputedStyle(el).backgroundColor,
              fg: getComputedStyle(el).color,
            }));
          expect(colors.bg).not.toBe(colors.fg);
          expect(
            await textContrast(page.locator(".code-block").first()),
          ).toBeGreaterThanOrEqual(4.5);
        }
        await page.screenshot({
          path: `/private/tmp/crowdzero-polish-${path}-${theme}.png`,
          fullPage: true,
          animations: "disabled",
        });
        await page.setViewportSize({ width: 390, height: 844 });
        await expect
          .poll(async () => {
            const box = await page.locator("aside.sidebar").boundingBox();
            return Math.round((box?.x || 0) + (box?.width || 0));
          })
          .toBeLessThanOrEqual(0);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          path,
        ).toBe(true);
        await page.screenshot({
          path: `/private/tmp/crowdzero-polish-${path}-${theme}-mobile.png`,
          fullPage: true,
          animations: "disabled",
        });
        await page.setViewportSize({ width: 1440, height: 1000 });
      }
      for (const mode of ["login", "signup"]) {
        await page.goto("/" + mode);
        await expect(page.locator(".auth-form-footer")).toBeVisible();
        await page.screenshot({
          path: `/private/tmp/crowdzero-polish-${mode}-${theme}.png`,
          fullPage: true,
          animations: "disabled",
        });
        await page.setViewportSize({ width: 390, height: 844 });
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        await page.screenshot({
          path: `/private/tmp/crowdzero-polish-${mode}-${theme}-mobile.png`,
          fullPage: true,
          animations: "disabled",
        });
        await page.setViewportSize({ width: 1440, height: 1000 });
      }
    }
    expect(errors).toEqual([]);
  });
});
