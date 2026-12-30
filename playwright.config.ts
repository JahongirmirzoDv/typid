import { defineConfig, devices } from "@playwright/test";

// By default the end-to-end tests run against the built site on Cloudflare's
// local emulator, with its headers and the sync service. While developing,
// point them at a running dev server instead (which has no sync service):
//   E2E_BASE_URL=http://e2e.localhost:3210 npx playwright test
const external = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  fullyParallel: true,
  reporter: [["list"]],
  use: {
    baseURL: external ?? "http://127.0.0.1:8787",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: external
    ? undefined
    : {
        command: "npm run build && npm run preview",
        url: "http://127.0.0.1:8787",
        // A server that is already there may serve an older build. Playwright then stops and says so.
        reuseExistingServer: false,
        timeout: 300_000,
      },
});
