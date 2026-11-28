import { defineConfig, devices } from "@playwright/test"
import { config as loadEnv } from "dotenv"

// Same environment the dev server uses (Clerk keys, E2E user credentials, DEMO_PROJECT_ID).
loadEnv({ path: ".env.local" })

export const AUTH_STATE = "e2e/.auth/user.json"

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: false,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
  },
  projects: [
    { name: "public", testMatch: /public\.spec\.ts/ },
    { name: "signed-in", testMatch: /^(?!.*public).*\.spec\.ts$/, use: { storageState: AUTH_STATE } },
  ],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 120_000,
  },
})
