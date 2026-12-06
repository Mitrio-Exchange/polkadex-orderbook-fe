import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const baseURL = "http://127.0.0.1:5192";
const vite = "node node_modules/vite/bin/vite.js";
const config = "--config e2e/layout/vite.config.ts";

export default defineConfig({
  testDir: "./layout",
  testMatch: "*.spec.ts",
  workers: 1,
  use: {
    baseURL,
    channel: process.env.E2E_BROWSER_CHANNEL || undefined,
    trace: "retain-on-failure",
  },
  webServer: {
    command: `${vite} build ${config} && ${vite} preview ${config}`,
    cwd: root,
    url: `${baseURL}/e2e/layout/index.html`,
  },
  outputDir: "./.run/layout",
  reporter: "list",
});
