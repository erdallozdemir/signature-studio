import { defineConfig, devices } from "@playwright/test";

/**
 * Browser tests run against the production static export (`out/`), served by
 * `scripts/serve-static.mjs` with the same security headers as `vercel.json`.
 * Run `npm run build` first.
 */
const PORT = Number(process.env.PORT ?? 4173);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
  },
  webServer: {
    command: `node scripts/serve-static.mjs --port ${PORT}`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    {
      name: "firefox",
      use: { ...devices["Desktop Firefox"] },
      // Core flows plus the cross-engine audit (functionality + responsive).
      testMatch: [/core\.spec\.ts$/, /audit[\\/]cross\.spec\.ts$/],
    },
    {
      name: "webkit",
      use: { ...devices["Desktop Safari"] },
      testMatch: [/core\.spec\.ts$/, /audit[\\/]cross\.spec\.ts$/],
    },
  ],
});
