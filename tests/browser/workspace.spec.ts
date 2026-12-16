import { test, expect } from "@playwright/test";
test("all product surfaces load without browser exceptions", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const route of [
    "/dashboard",
    "/traders",
    "/consensus",
    "/exposure",
    "/proof",
    "/reports",
    "/dashboard/methodology",
    "/dashboard/integrations",
    "/dashboard/source-status",
  ]) {
    await page.goto(route);
    await expect(page.locator("h1").first()).toBeVisible();
    await expect(page.locator("aside")).toContainText("CROWDZERO");
    await expect(page.locator("body")).not.toContainText("Application error");
  }
  expect(errors).toEqual([]);
  await page.goto("/dashboard");
  await page.evaluate(() => localStorage.setItem("crowdzero:theme", "dark"));
  await page.reload();
  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.goto("/dashboard");
  await expect(page.locator("main.content > div").last()).toHaveCSS(
    "opacity",
    "1",
  );
  await page.screenshot({
    path: "output/screenshots/overview-desktop.png",
    fullPage: true,
  });
});
test("horizon switches, follow preferences, and mobile navigation work", async ({
  page,
}) => {
  await page.goto("/traders");
  const follow = page.getByRole("button", { name: /^Follow / }).first();
  if (await follow.count()) {
    await follow.click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto("/dashboard/traders");
  }
  await page.getByRole("link", { name: "1D", exact: true }).click();
  await expect(page).toHaveURL(/window=1D/, { timeout: 45000 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Exposure map" })
    .click();
  await expect(page.locator("h1")).toHaveText("Exposure map");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
  await page.screenshot({
    path: "output/screenshots/exposure-mobile.png",
    fullPage: true,
  });
});
test("public API validates horizons and protects mutations", async ({
  request,
}) => {
  expect((await request.get("/api/v1/consensus?window=invalid")).status()).toBe(
    process.env.CENTAUR_TEST_ANALYTICS === "true" ? 400 : 403,
  );
  expect((await request.post("/api/admin/sync")).status()).toBe(401);
  expect(
    (
      await request.post("/api/webhooks/centaur", { data: { id: "bad" } })
    ).status(),
  ).toBe(401);
  expect((await request.get("/api/cron")).status()).toBe(401);
  expect(
    (await request.get("/api/v1/exposure?traderIds=1,not-an-id")).status(),
  ).toBe(process.env.CENTAUR_TEST_ANALYTICS === "true" ? 400 : 403);
  expect(
    (await request.get(`/api/v1/proof?assetId=${"9".repeat(30)}`)).status(),
  ).toBe(process.env.CENTAUR_TEST_ANALYTICS === "true" ? 400 : 403);
  const r = await request.get("/api/v1/status");
  expect(r.status()).toBe(
    process.env.CENTAUR_TEST_ANALYTICS === "true" ? 200 : 403,
  );
  if (r.status() === 200) expect((await r.json()).data.storage).toBe("mongodb");
});
test("MCP initializes and advertises all four tools", async ({ request }) => {
  const headers = {
    accept: "application/json, text/event-stream",
    "content-type": "application/json",
  };
  const init = await request.post("/api/mcp", {
    headers,
    data: {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "test", version: "1" },
      },
    },
  });
  expect(init.status()).toBe(200);
  expect((await init.json()).result.serverInfo.name).toBe("crowdzero");
  const tools = await request.post("/api/mcp", {
    headers,
    data: { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
  });
  expect(tools.status()).toBe(200);
  expect(
    (await tools.json()).result.tools
      .map((t: { name: string }) => t.name)
      .sort(),
  ).toEqual([
    "check_exposure",
    "get_consensus",
    "get_signal_record",
    "get_trader_score",
  ]);
});
test("live evidence opens in trader profiles, asset views and report cards", async ({
  page,
  request,
}) => {
  test.skip(
    process.env.CENTAUR_TEST_ANALYTICS !== "true",
    "Requires an explicit source distribution grant or authenticated local testing",
  );
  const traders = await (await request.get("/api/v1/traders")).json();
  const t = traders.data.find((t: { calls: number }) => t.calls > 0);
  expect(t).toBeTruthy();
  await page.goto(`/traders/${t.traderId}`);
  await expect(
    page.getByRole("heading", { name: "The score, call by call" }),
  ).toBeVisible();
  const score = await (
    await request.get(`/api/v1/traders/${t.traderId}`)
  ).json();
  expect(score.data.history.length).toBeGreaterThan(0);
  const reports = await (await request.get("/api/v1/reports")).json();
  expect(reports.data.length).toBeGreaterThan(0);
  const f = reports.data[0];
  await page.goto(`/reports/${encodeURIComponent(f.id)}`);
  await expect(page.getByRole("heading", { name: f.title })).toBeVisible();
  const card = await request.get(`/api/cards/${encodeURIComponent(f.id)}`);
  expect(card.status()).toBe(200);
  expect(card.headers()["content-type"]).toContain("image/png");
  expect((await card.body()).length).toBeGreaterThan(1000);
  const consensus = await (await request.get("/api/v1/consensus")).json();
  await page.goto(`/consensus/${consensus.data[0].assetId}`);
  await expect(
    page.getByRole("heading", { name: "Who is positioned" }),
  ).toBeVisible();
});
