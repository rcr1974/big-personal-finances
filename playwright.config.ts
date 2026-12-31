import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3457",
    locale: "es-ES",
    acceptDownloads: true,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "node dist/server/entry.js",
    url: "http://127.0.0.1:3457/api/health",
    reuseExistingServer: process.env.E2E_EXTERNAL_SERVER === "true",
    timeout: 30_000,
    env: {
      NODE_ENV: "test",
      PORT: "3457",
      SERVE_STATIC: "true",
      DATABASE_URL: "file:data/e2e-test.db",
      CIERRE_DISABLE_BOOTSTRAP_NONCE: "true",
    },
  },
});
