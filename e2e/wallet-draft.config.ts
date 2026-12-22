import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";

const baseURL = "http://127.0.0.1:5197";
const vite = "node node_modules/vite/bin/vite.js";
const config = "--config e2e/wallet-draft/vite.config.ts";
export default defineConfig({
  testDir: ".",
  testMatch: ["price-guard.spec.ts", "12-nova-wallet.spec.ts", "13-wallet-draft.spec.ts", "14-wallet-accounts.spec.ts", "bridge-preview.spec.ts", "backup-restore.spec.ts", "demo.spec.ts", "exit-recovery.spec.ts"],
  workers: 1,
  use: { baseURL, channel: process.env.E2E_BROWSER_CHANNEL || undefined },
  webServer: {
    command: `${vite} build ${config} && ${vite} preview ${config}`,
    env: { PROJECT_ID: "" },
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    url: baseURL,
  },
  outputDir: "./.run/wallet-draft-results",
});
