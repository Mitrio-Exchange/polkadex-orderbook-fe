import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const policy = () => import("./browser.mjs");
const hosted = { GITHUB_ACTIONS: "true", RUNNER_ENVIRONMENT: "github-hosted" };

test("only hosted Actions gets an unfiltered regression run", async () => {
  const { regressionScope } = await policy();
  for (const env of [{}, { CI: "true" }, { ...hosted, RUNNER_ENVIRONMENT: "self-hosted" }, { ORDERBOOK_TEST_TITLE: "   " }]) {
    assert.throws(() => regressionScope(env), /targeted/);
  }
  assert.equal(regressionScope(hosted), undefined);
  assert.throws(() => regressionScope({ ...hosted, ORDERBOOK_TEST_TITLE: "header" }), /unfiltered/);
});

test("a local title is literal, not a way to request every test with a wildcard", async () => {
  const { regressionScope } = await policy();
  const scope = regressionScope({ ORDERBOOK_TEST_TITLE: "Funds (phone).*" });
  assert.ok(scope.test("layout Funds (phone).* 320px"));
  assert.ok(!scope.test("layout Funds phone"));
  assert.ok(!regressionScope({ ORDERBOOK_TEST_TITLE: ".*" }).test("any test"));
});

test("install and local checks use the same standard cache despite inherited browser overrides", async () => {
  const { browserCommand } = await policy();
  const stale = { PLAYWRIGHT_BROWSERS_PATH: "/tmp/old", E2E_BROWSER_CHANNEL: "chrome",
    npm_config_playwright_browsers_path: "/tmp/old", npm_package_config_playwright_browsers_path: "/tmp/old" };
  for (const args of [["install"], ["layout", "phone controls"]]) {
    const cmd = browserCommand(args, stale, "darwin", "/Users/developer");
    assert.equal(cmd.env.PLAYWRIGHT_BROWSERS_PATH, "/Users/developer/Library/Caches/ms-playwright");
    for (const name of Object.keys(stale).slice(1)) assert.equal(cmd.env[name], undefined);
    assert.match(cmd.args[0], /e2e\/node_modules\/@playwright\/test\/cli.js$/);
  }
});

test("direct configs reject nonstandard browser paths and channel overrides", async () => {
  const { checkCache } = await policy();
  for (const path of ["/tmp/browser", "/private/tmp/browser", "0", "/other"]) {
    assert.throws(() => checkCache({ PLAYWRIGHT_BROWSERS_PATH: path }), /cache/);
  }
  assert.throws(() => checkCache({ E2E_BROWSER_CHANNEL: "chrome" }), /channel/);
  assert.throws(() => checkCache({ npm_config_playwright_browsers_path: "/tmp/old" }), /cache/);
});

test("only a named offline suite and explicit target reach the local CLI", async () => {
  const { browserCommand } = await policy();
  for (const args of [[], ["layout"], ["layout", " "], ["install","extra"], ["venue", "test"], ["layout","test","--grep"]]) {
    assert.throws(() => browserCommand(args, {}), /Usage/);
  }
  for (const suite of ["layout", "ipfs", "wallet-draft", "maintenance"]) {
    const cmd = browserCommand([suite, "a specific test"], {});
    assert.deepEqual(cmd.args.slice(1), ["test", "--config", "e2e/" + suite + ".config.ts"]);
    assert.equal(cmd.env.ORDERBOOK_TEST_TITLE, "a specific test");
    assert.equal(cmd.env.MAINTENACE_MODE === "true", suite === "maintenance");
    assert.equal(cmd.envFile, suite === "layout" ? ".env.example" : ".env.ipfs.example");
  }
});

test("the hosted layout job allows 25 minutes for all four browser suites", () => {
  const flow = read("../../.github/workflows/layout.yml");
  const job = flow.split(/^  layout:\s*$/m)[1]?.split(/^  \S/m)[0];
  assert.ok(job, "missing hosted layout job");
  assert.deepEqual(job.match(/^    timeout-minutes:.*$/gm), ["    timeout-minutes: 25"]);
});

test("project configs and the hosted workflow keep the same four regression suites", () => {
  const flow = read("../../.github/workflows/layout.yml");
  assert.match(flow, /runs-on: ubuntu-latest/);
  for (const suite of ["layout", "wallet-draft", "ipfs", "maintenance"]) {
    assert.ok(flow.includes("test --config e2e/" + suite + ".config.ts\n"), suite);
    const config = read("../" + suite + ".config.ts");
    if (suite === "maintenance") assert.match(config, /\.\.\.staticSite/);
    else assert.match(config, /grep: regressionScope\(\)/);
    assert.doesNotMatch(config, /E2E_BROWSER_CHANNEL/);
  }
  assert.match(read("../playwright.config.ts"), /checkCache\(\)/);
});

test("the shared agent rules and contributor guide specify the same browser policy", () => {
  for (const path of ["AGENTS.md", "GEMINI.md", "CLAUDE.md", ".cursor/rules/tdd.mdc", ".github/copilot-instructions.md", "docs/HANDOVER.md", "e2e/README.md"]) {
    const doc = read("../../" + path);
    for (const term of ["test-first", "GitHub-hosted", "Library/Caches/ms-playwright", "Jamf", "targeted"]) {
      assert.ok(doc.includes(term), path + " needs " + term);
    }
    assert.doesNotMatch(doc, /failures, in any order/);
  }
});

test("a broad filename filter cannot select a whole local suite", async () => {
  const { browserCommand, regressionScope } = await policy();
  const joined = "chromium header.spec.ts wallet menu stays on screen";
  for (const title of ["spec", ".", ".spec.ts", "chromium header.spec.ts", "wallet"]) {
    assert.throws(() => browserCommand(["layout", title], {}), /specific/);
    assert.ok(!regressionScope({ ORDERBOOK_TEST_TITLE: title }).test(joined));
  }
  const scope = regressionScope({ ORDERBOOK_TEST_TITLE: "wallet menu" });
  assert.ok(scope.test(joined));
  assert.ok(!scope.test("chromium header.spec.ts phone controls remain reachable"));
});

test("a temporary home cannot become the standard installation or test cache", async () => {
  const { browserCommand, checkCache } = await policy();
  for (const home of ["/tmp/job", "/private/tmp/job", "/var/tmp/job"]) {
    assert.throws(() => browserCommand(["install"], {}, "darwin", home), /temporary/);
    assert.throws(() => checkCache({}, "darwin", home), /temporary/);
  }
  assert.throws(() => checkCache({ LOCALAPPDATA: "/tmp/job" }, "win32", "/Users/dev"), /cache/);
});

test("a redirected cache parent is checked before the cache exists", async () => {
  const { checkCache } = await policy();
  const { mkdirSync, symlinkSync, unlinkSync, rmdirSync, mkdtempSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const home = mkdtempSync("./test-cache-link-");
  try {
    mkdirSync(home + "/Library");
    symlinkSync(tmpdir(), home + "/Library/Caches", "dir");
    assert.throws(() => checkCache({}, "darwin", home), /temporary/);
  } finally {
    unlinkSync(home + "/Library/Caches");
    rmdirSync(home + "/Library");
    rmdirSync(home);
  }
});

test("engineering rules and assistant prompts keep test-first work at every level", () => {
  for (const name of ["ENGINEERING-RULES", "AI-ASSISTANT-PROMPT"]) {
    const guide = read("../../docs/" + name + ".md");
    assert.doesNotMatch(guide, /in any order|needs no new ones/);
    assert.ok(guide.includes("test-first"));
  }
  assert.match(read("../README.md").split("## Separate venue qualification")[1], /npm ci --prefix e2e/);
});
