import { checkCache } from "./scripts/browser.mjs";
// One worker, in order: the specs share one chain and one set of accounts, and each builds on what
// the one before it left (a registered key, a deposit). Everything a run writes is under E2E_RUN_DIR.
import { defineConfig } from "@playwright/test";
import { resolve } from "node:path";

import { ENV } from "./lib/env";

checkCache();

export default defineConfig({
  testDir: "./tests",
  outputDir: resolve(ENV.runDir, "artifacts"),
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 5 * 60_000,
  expect: { timeout: 20_000 },
  reporter: [
    ["list"],
    ["json", { outputFile: resolve(ENV.runDir, "results.json") }],
    ["html", { outputFolder: resolve(ENV.runDir, "report"), open: "never" }],
  ],
  use: {
    baseURL: ENV.baseUrl,
    headless: true,
    actionTimeout: 20_000,
    navigationTimeout: 30_000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /00-.*\.spec\.ts/ },
    { name: "flows", testMatch: /[1-9]\d-.*\.spec\.ts/, dependencies: ["setup"] },
  ],
});
