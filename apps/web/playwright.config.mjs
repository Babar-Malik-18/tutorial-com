import { defineConfig } from "@playwright/test";

/**
 * End-to-end tests run against a production build (`npm run build` first), in the mock API mode.
 * Locally on Windows, run them in Docker (see README, Troubleshooting).
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:3100", trace: "retain-on-failure" },
  webServer: { command: "npm start -- -p 3100", url: "http://localhost:3100/login", reuseExistingServer: !process.env.CI, timeout: 60_000 },
});
