import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:3197";

export default defineConfig({
  testDir: "./e2e",
  use: { baseURL, trace: "on-first-retry" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile-webkit", use: { ...devices["iPhone 13"], browserName: "webkit" } },
  ],
  webServer: {
    command: "node --require ./e2e/fixture-db.cjs ./node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3197",
    url: baseURL,
    reuseExistingServer: false,
    env: {
      NODE_OPTIONS: "--require ./e2e/fixture-db.cjs",
      NODE_ENV: "development",
      APP_URL: baseURL,
      DEMO_MODE: "true",
      DATABASE_URL: "postgresql://playwright:fixture@127.0.0.1:1/playwright",
      SESSION_SECRET: "playwright-local-only-session-fixture",
      QR_SECRET: "playwright-local-only-qr-fixture",
      CONGRESSUS_API_KEY: "",
      CONGRESSUS_API_BASE_URL: "http://127.0.0.1:1",
    },
  },
});
