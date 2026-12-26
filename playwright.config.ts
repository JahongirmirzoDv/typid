import { defineConfig, devices } from "@playwright/test";

// By default the end-to-end tests run against the real static export, served
// as plain files. While developing, point them at a running dev server instead:
//   E2E_BASE_URL=http://e2e.localhost:3210 npx playwright test
const external = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  fullyParallel: true,
  reporter: [["list"]],
  use: {
    baseURL: external ?? "http://127.0.0.1:4173",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: external
    ? undefined
    : {
        command: "npm run build && node scripts/serve-out.mjs 4173",
        url: "http://127.0.0.1:4173",
        reuseExistingServer: true,
        timeout: 300_000,
      },
});
