import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, renameSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { stampArtifact, verifyArtifact } from "./ipfsArtifact.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const source = { commit: git("rev-parse", "HEAD"), dirty: git("status", "--porcelain").length > 0 };
const stage = mkdtempSync(join(root, ".ipfs-build-"));
const output = join(root, "dist-ipfs");
try {
  await build({ mode: "ipfs", build: { outDir: stage, emptyOutDir: true } });
  stampArtifact(stage, source);
  const manifest = verifyArtifact(stage);
  // A failed build or package check leaves the previous output intact. Only a
  // fully checked stage replaces it; no publishing or IPFS daemon is invoked.
  if (existsSync(output)) rmSync(output, { recursive: true });
  renameSync(stage, output);
  console.log(`IPFS package: dist-ipfs (${Object.keys(manifest.files).length} verified files, source ${source.commit}${source.dirty ? ", uncommitted changes" : ""})`);
} catch (error) {
  console.error("IPFS package failed. Do not publish a previous dist-ipfs as this build.");
  throw error;
} finally { rmSync(stage, { recursive: true, force: true }); }
