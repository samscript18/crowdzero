import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
test("legacy analytical pages require login and preserve the requested horizon", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const route of [
    "traders",
    "consensus",
    "exposure",
    "proof",
    "reports",
  ]) {
    await page.goto(`/${route}?window=1D`);
    await expect(page).toHaveURL(
      (url) =>
        url.pathname === "/login" &&
        url.searchParams.get("next") === `/dashboard/${route}?window=1D`,
    );
    await expect(page.locator("aside.sidebar")).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});
test("dashboard sign-in remains usable on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/dashboard/watchlist?view=mine");
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/login" &&
      url.searchParams.get("next") === "/dashboard/watchlist?view=mine",
  );
  await expect(
    page.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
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
    process.env.CENTAUR_TEST_ANALYTICS !== "true" ||
      !process.env.WORKSPACE_AUTH_STORAGE_STATE,
    "Requires source permission and isolated authenticated browser storage state",
  );
  const state = JSON.parse(
    await readFile(process.env.WORKSPACE_AUTH_STORAGE_STATE!, "utf8"),
  );
  await page.context().addCookies(state.cookies);
  const traders = await (await request.get("/api/v1/traders")).json();
  const t = traders.data.find((t: { calls: number }) => t.calls > 0);
  expect(t).toBeTruthy();
  await page.goto(`/traders/${t.traderId}`);
  await expect(
    page.getByRole("heading", { name: "The calls behind the score" }),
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
