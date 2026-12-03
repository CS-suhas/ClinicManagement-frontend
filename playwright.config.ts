import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "colombo",
      use: { ...devices["Desktop Chrome"], timezoneId: "Asia/Colombo" },
    },
    {
      name: "new-york",
      use: { ...devices["Desktop Chrome"], timezoneId: "America/New_York" },
    },
    {
      name: "utc",
      use: { ...devices["Desktop Chrome"], timezoneId: "UTC" },
    },
  ],
  webServer: {
    command: "npm run build && node scripts/start-standalone.mjs",
    url: `${BASE_URL}/runtime-config`,
    env: { PORT: String(PORT), HOSTNAME: "localhost" },
    reuseExistingServer: false,
    timeout: 300_000,
  },
});
