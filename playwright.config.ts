import { defineConfig } from "@playwright/test";

const port = process.env.E2E_PORT ?? "3000";

/**
 * Runs against a production build and the local Supabase.
 * E2E_PORT lets several checkouts run side by side. PLAYWRIGHT_CHROMIUM points to an installed browser when Playwright's own download is not available.
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 45_000,
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  workers: 3,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    locale: "en-GB",
    timezoneId: "Europe/Berlin",
    viewport: { width: 1280, height: 860 },
    actionTimeout: 10_000,
    navigationTimeout: 20_000,
    trace: "retain-on-failure",
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM },
  },
  projects: [
    { name: "setup", testMatch: "sample-account.setup.ts" },
    { name: "app", testMatch: "*.spec.ts", dependencies: ["setup"] },
  ],
  webServer: {
    command: `npm run start -- -p ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
  },
});
