// Keep Playwright's browser selection consistent before it loads, including during install.
import { spawnSync } from "node:child_process";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { readFileSync } from "node:fs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const overrides = ["PLAYWRIGHT_BROWSERS_PATH", "npm_config_playwright_browsers_path",
  "npm_package_config_playwright_browsers_path", "E2E_BROWSER_CHANNEL"];
const suites = ["layout", "wallet-draft", "ipfs", "maintenance"];

function cache(platform, home) {
  if (platform === "darwin") return join(home, "Library", "Caches", "ms-playwright");
  if (platform === "win32") return join(home, "AppData", "Local", "ms-playwright");
  return join(home, ".cache", "ms-playwright");
}

export function checkCache(env = process.env) {
  if (env.E2E_BROWSER_CHANNEL) throw Error("Use the pinned Chromium build without a channel override.");
  const standard = cache(process.platform, homedir());
  const selected = env.PLAYWRIGHT_BROWSERS_PATH || env.npm_config_playwright_browsers_path ||
    env.npm_package_config_playwright_browsers_path;
  if ((selected && selected !== standard) ||
      (!selected && process.platform === "linux" && env.XDG_CACHE_HOME && join(env.XDG_CACHE_HOME, "ms-playwright") !== standard)) {
    throw Error("Use the standard Playwright cache. See e2e/README.md.");
  }
}

// Run this in the configs as well so a direct Playwright invocation cannot accidentally run everything.
export function regressionScope(env = process.env) {
  checkCache(env);
  const title = env.ORDERBOOK_TEST_TITLE?.trim();
  if (env.GITHUB_ACTIONS === "true" && env.RUNNER_ENVIRONMENT === "github-hosted") {
    if (title) throw Error("Hosted browser regression must be unfiltered.");
    return undefined;
  }
  if (!title) throw Error("Use a targeted local browser check. See e2e/README.md.");
  return new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
}

export function browserCommand(args, inherited, platform = process.platform, home = homedir()) {
  const [suite, title] = args;
  const env = { ...inherited };
  for (const key of overrides) delete env[key];
  env.PLAYWRIGHT_BROWSERS_PATH = cache(platform, home);
  const cli = join(root, "e2e/node_modules/@playwright/test/cli.js");
  if (suite === "install" && args.length === 1) {
    return { env, args: [cli, "install", "chromium", "--only-shell"] };
  }
  if (args.length !== 2 || !suites.includes(suite) || !title.trim()) {
    throw Error('Usage: node e2e/scripts/browser.mjs install | <suite> "specific test title"');
  }
  env.ORDERBOOK_TEST_TITLE = title.trim();
  env.MAINTENACE_MODE = String(suite === "maintenance");
  return { env, envFile: suite === "layout" ? ".env.example" : ".env.ipfs.example",
    args: [cli, "test", "--config", "e2e/" + suite + ".config.ts"] };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const command = browserCommand(process.argv.slice(2), process.env);
  const fixture = command.envFile ? parseEnv(readFileSync(join(root, command.envFile), "utf8")) : {};
  const env = { ...command.env, ...fixture, MAINTENACE_MODE: command.env.MAINTENACE_MODE };
  checkCache(env);
  const child = spawnSync(process.execPath, command.args, { cwd: root, env, stdio: "inherit" });
  if (child.error) throw child.error;
  process.exitCode = child.status ?? 1;
}
