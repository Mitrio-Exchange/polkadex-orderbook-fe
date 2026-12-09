import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";

const origin = "http://127.0.0.1:5198";
const base = "/releases/test-release/";
export default defineConfig({
  testDir: "./ipfs",
  workers: 1,
  use: { baseURL: origin + base, channel: process.env.E2E_BROWSER_CHANNEL || undefined },
  webServer: [5198, 5199].map((port, index) => ({
    command: (index === 0 ? "node scripts/build-ipfs.mjs && " : "") +
      `node node_modules/vite/bin/vite.js preview --mode ipfs --outDir dist-ipfs --base ${base} --host 127.0.0.1 --port ${port} --strictPort`,
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    url: `http://127.0.0.1:${port}${base}`,
  })),
  outputDir: "./.run/ipfs",
});
