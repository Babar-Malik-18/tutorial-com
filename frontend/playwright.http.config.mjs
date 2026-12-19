import { defineConfig } from "@playwright/test";

/**
 * End-to-end tests against the real API (backend/api on an in-memory MongoDB with demo accounts).
 * The web build must have been made with NEXT_PUBLIC_API_MODE=http. Set API_DIR to the backend/api folder.
 */
const apiDir = process.env.API_DIR ?? "../backend/api";
export default defineConfig({
  testDir: "./e2e-http",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:3100", trace: "retain-on-failure" },
  webServer: [
    { command: `node ${apiDir}/scripts/e2e-server.js`, url: "http://localhost:4000/api/v1/health", reuseExistingServer: !process.env.CI, timeout: 120_000 },
    // The web app relays /api/v1 to the API (lib/apiRelay.js) when built with NEXT_PUBLIC_API_BASE_URL=/api/v1, as on Render.
    { command: "npm start -- -p 3100", url: "http://localhost:3100/login", reuseExistingServer: !process.env.CI, timeout: 60_000, env: { API_ORIGIN: "http://localhost:4000" } },
  ],
});
