import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";

const origin = "http://127.0.0.1:5198";
const base = "/releases/test-release/";
export default defineConfig({
  testDir: "./ipfs",
  workers: 1,
  use: { baseURL: origin + base, channel: process.env.E2E_BROWSER_CHANNEL || undefined },
  webServer: {
    command: `node scripts/build-ipfs.mjs && node node_modules/vite/bin/vite.js preview --mode ipfs --outDir dist-ipfs --base ${base} --host 127.0.0.1 --port 5198 --strictPort`,
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    url: origin + base,
  },
  outputDir: "./.run/ipfs",
});
