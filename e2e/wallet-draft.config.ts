import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";

const baseURL = "http://127.0.0.1:5197";
const vite = "node node_modules/vite/bin/vite.js";
const config = "--config e2e/wallet-draft/vite.config.ts";
export default defineConfig({
  testDir: "./tests",
  testMatch: "13-wallet-draft.spec.ts",
  workers: 1,
  use: { baseURL, channel: process.env.E2E_BROWSER_CHANNEL || undefined },
  webServer: {
    command: `${vite} build ${config} && ${vite} preview ${config}`,
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    url: baseURL,
  },
  outputDir: "./.run/wallet-draft-results",
});
