import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/browser",
  timeout: 120000,
  expect: { timeout: 45000 },
  use: {
    baseURL: process.env.PUBLIC_TEST_URL || "http://localhost:3000",
    browserName: "chromium",
    extraHTTPHeaders: process.env.CENTAUR_LOCAL_TEST_TOKEN
      ? { "x-crowdzero-local-test-token": process.env.CENTAUR_LOCAL_TEST_TOKEN }
      : {},
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH },
    trace: "retain-on-failure",
  },
  reporter: "list",
  workers: 1,
});
