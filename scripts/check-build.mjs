#!/usr/bin/env node
/**
 * Build the app for real, then check what would ship.
 *
 * WHY THIS EXISTS. From 2026-09-14 to 2026-09-29 every production build failed
 * ("URI malformed" - a brand placeholder reached Vite's HTML parser before the
 * plugin that replaces it). Typecheck, tests, guards and the dev server all
 * passed the whole time, because none of them runs the production pipeline.
 * preflight said "all checks passed" on a tree that could not be deployed.
 *
 * And once there is an artifact, it is the only place a leak can be seen for
 * certain. So after building, this asserts:
 *
 *   1. no `%BRAND_X%` placeholder survived into index.html
 *   2. no value from .env whose KEY is NOT in the env allowlist appears in any
 *      shipped file. The allowlist is read from src/config/envKeys.ts itself,
 *      so this cannot drift from what vite.config.ts actually injects. The
 *      failure names the KEY and never prints the value.
 *
 * Builds into a temporary directory, so an existing dist/ is untouched.
 */
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { writeFileSync } from "node:fs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);

const { build } = await import("vite");
const esbuild = await import("esbuild");

/* ---- the allowlist, from the real module ---- */
const bundled = await esbuild.build({
  entryPoints: [join(root, "src/config/envKeys.ts")],
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
  logLevel: "silent",
});
const envKeysFile = join(mkdtempSync(join(tmpdir(), "mm-envkeys-")), "envKeys.mjs");
writeFileSync(envKeysFile, bundled.outputFiles[0].text);
const { CORE_ENV_KEYS, APP_ENV_KEYS, candidatesFor } = await import(pathToFileURL(envKeysFile).href);
const declared = new Set(
  [...CORE_ENV_KEYS, ...APP_ENV_KEYS].flatMap((k) => candidatesFor(k.name))
);

/* ---- the env files, parsed directly (not process.env: PATH and HOME are not the question) ---- */
const envValues = new Map();
for (const f of [".env", ".env.local", ".env.production", ".env.production.local"]) {
  if (!existsSync(f)) continue;
  for (const line of readFileSync(f, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    envValues.set(m[1], v);
  }
}

/* ---- build ---- */
const outDir = mkdtempSync(join(tmpdir(), "mm-build-"));
let failed = false;
const fail = (msg) => { failed = true; console.error(`  FAIL ${msg}`); };

try {
  await build({ logLevel: "warn", build: { outDir, emptyOutDir: true } });
} catch (e) {
  console.error(`  FAIL the production build did not complete: ${e?.message ?? e}`);
  rmSync(outDir, { recursive: true, force: true });
  process.exit(1);
}

/* ---- 1. placeholders ---- */
const html = readFileSync(join(outDir, "index.html"), "utf8");
const leftover = html.match(/%BRAND_[A-Z_]+%/g);
if (leftover) fail(`index.html still contains ${[...new Set(leftover)].join(", ")}`);

/* ---- 2. undeclared env values in the artifact ---- */
const files = [];
const walk = (d) => {
  for (const name of readdirSync(d)) {
    const p = join(d, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (!/\.(wasm|png|jpe?g|webp|ico|woff2?)$/i.test(name)) files.push(p);
  }
};
walk(outDir);
const shipped = files.map((f) => readFileSync(f, "utf8")).join("\n");

// Values too short or too common to mean anything ("true", "3000") would make
// this fail on a clean tree, which is worse than useless (learnings 10.9).
const MIN_LEN = 12;
// A value a DECLARED key also carries is injected legitimately under that
// name. Found on the first run: SITE_URL and APP_URL hold the same URL, and
// the guard blamed SITE_URL for APP_URL's legitimate presence.
const declaredValues = new Set(
  [...envValues].filter(([k]) => declared.has(k)).map(([, v]) => v)
);
const leaks = [];
for (const [key, value] of envValues) {
  if (declared.has(key)) continue;
  if (value.length < MIN_LEN) continue;
  if (declaredValues.has(value)) continue;
  if (shipped.includes(value)) leaks.push(key);
}
if (leaks.length) {
  fail(
    `value(s) of undeclared env key(s) found in the build: ${leaks.join(", ")} ` +
      "(values not printed). Something is inlining a key the allowlist does not list."
  );
}

rmSync(outDir, { recursive: true, force: true });
rmSync(dirname(envKeysFile), { recursive: true, force: true });

if (failed) process.exit(1);
console.log(
  `  build OK: ${files.length} shipped file(s) checked, ` +
    `${[...envValues.keys()].filter((k) => !declared.has(k)).length} undeclared env key(s) confirmed absent`
);
