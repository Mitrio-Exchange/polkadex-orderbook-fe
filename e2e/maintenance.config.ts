import { defineConfig } from "@playwright/test";
import staticSite from "./ipfs.config";

export default defineConfig({
  ...staticSite,
  testDir:"./maintenance",
  outputDir:"./.run/maintenance",
});
