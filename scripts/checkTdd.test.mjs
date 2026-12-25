// Tests for scripts/check-tdd.sh and scripts/check-pr-body.sh (docs/HANDOVER.md section 7).
// Each case builds a throwaway git repository, so the scripts run exactly as in CI.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const CHECK_TDD = resolve(here, "check-tdd.sh");
const CHECK_PR = resolve(here, "check-pr-body.sh");

const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" } });

const repo = () => {
  const dir = mkdtempSync(join(tmpdir(), "tdd-"));
  git(dir, "init", "-q", "-b", "main");
  git(dir, "config", "user.email", "t@example.com");
  git(dir, "config", "user.name", "t");
  git(dir, "config", "commit.gpgsign", "false");
  write(dir, "src/lib/math/add.ts", "export const add = (a: number, b: number) => a + b;\n");
  write(dir, "src/lib/math/add.test.ts", 'import { add } from "./add";\n');
  write(dir, "README.md", "x\n");
  commit(dir, "base");
  git(dir, "checkout", "-q", "-b", "work");
  return dir;
};
const write = (dir, path, text) => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};
const commit = (dir, message) => {
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", message);
};
// Each case starts from a local run: the runner's own CI and TDD_SKIP would otherwise leak in (CI is
// "true" on GitHub, which turns a missing base from a skip into a failure). A case that tests CI says so.
const run = (script, dir, env = {}) => spawnSync("bash", [script], { cwd: dir, encoding: "utf8", env: { ...process.env, CI: "", TDD_SKIP: "", TDD_BASE: "main", ...env } });

test("passes when a changed module's own test changes with it", () => {
  const dir = repo();
  write(dir, "src/lib/math/add.ts", "export const add = (a: number, b: number) => a + b + 0;\n");
  write(dir, "src/lib/math/add.test.ts", 'import { add } from "./add";\n// new case\n');
  commit(dir, "change with test");
  const r = run(CHECK_TDD, dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  rmSync(dir, { recursive: true, force: true });
});

test("fails, naming the file, when a module changes and no test does", () => {
  const dir = repo();
  write(dir, "src/lib/math/add.ts", "export const add = (a: number, b: number) => b + a;\n");
  commit(dir, "change without test");
  const r = run(CHECK_TDD, dir);
  assert.equal(r.status, 1);
  assert.match(r.stdout + r.stderr, /src\/lib\/math\/add\.ts/);
  rmSync(dir, { recursive: true, force: true });
});

test("accepts a changed test elsewhere that imports the module", () => {
  const dir = repo();
  write(dir, "src/features/buy/Buy.tsx", "export const Buy = () => null;\n");
  write(dir, "src/pages/Trade.flow.test.tsx", 'import { Buy } from "@/features/buy/Buy";\n');
  commit(dir, "screen with a flow test");
  const r = run(CHECK_TDD, dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  rmSync(dir, { recursive: true, force: true });
});

test("accepts a changed test that reaches the module through the screen it renders", () => {
  const dir = repo();
  write(dir, "src/components/trading/Options.tsx", "export const Options = () => null;\n");
  write(dir, "src/pages/Trade.tsx", 'import { Options } from "@/components/trading/Options";\nexport const Trade = Options;\n');
  commit(dir, "base screen");
  git(dir, "branch", "-f", "main", "HEAD");
  write(dir, "src/components/trading/Options.tsx", "export const Options = () => 1;\n");
  write(dir, "src/pages/Trade.drafts.test.tsx", 'import { Trade } from "./Trade";\n// new case\n');
  commit(dir, "option label, tested through the page");
  const r = run(CHECK_TDD, dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  rmSync(dir, { recursive: true, force: true });
});

test("a test further than two imports away does not count", () => {
  const dir = repo();
  write(dir, "src/lib/deep/d.ts", "export const d = 1;\n");
  write(dir, "src/lib/deep/c.ts", 'export { d as c } from "./d";\n');
  write(dir, "src/lib/deep/b.ts", 'export { c as b } from "./c";\n');
  write(dir, "src/lib/deep/a.ts", 'export { b as a } from "./b";\n');
  write(dir, "src/App.tsx", 'import { a } from "@/lib/deep/a";\nexport const App = a;\n');
  commit(dir, "base chain");
  git(dir, "branch", "-f", "main", "HEAD");
  write(dir, "src/lib/deep/d.ts", "export const d = 2;\n");
  write(dir, "src/App.test.tsx", 'import { App } from "./App";\n');
  commit(dir, "far change");
  const r = run(CHECK_TDD, dir);
  assert.equal(r.status, 1);
  assert.match(r.stdout + r.stderr, /src\/lib\/deep\/d\.ts/);
  rmSync(dir, { recursive: true, force: true });
});

test("a test that only mentions the name in a comment does not count", () => {
  const dir = repo();
  write(dir, "src/features/buy/Buy.tsx", "export const Buy = () => null;\n");
  write(dir, "src/pages/Other.test.tsx", "// Buy is tested elsewhere\n");
  commit(dir, "screen without a test");
  const r = run(CHECK_TDD, dir);
  assert.equal(r.status, 1);
  assert.match(r.stdout + r.stderr, /src\/features\/buy\/Buy\.tsx/);
  rmSync(dir, { recursive: true, force: true });
});

test("skips what other checks cover: copy decks, type declarations, fixtures, docs", () => {
  const dir = repo();
  write(dir, "src/copy/funds.ts", 'export const FUNDS = { a: "b" };\n');
  write(dir, "src/vite-env.d.ts", "declare const x: string;\n");
  write(dir, "src/lib/indexer/fixtures/a.json", "{}\n");
  write(dir, "docs/X.md", "y\n");
  commit(dir, "words and docs");
  const r = run(CHECK_TDD, dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  rmSync(dir, { recursive: true, force: true });
});

test("a deleted module needs no test, and a pure test change passes", () => {
  const dir = repo();
  git(dir, "rm", "-q", "src/lib/math/add.ts");
  write(dir, "src/lib/math/add.test.ts", "// gone\n");
  commit(dir, "delete");
  assert.equal(run(CHECK_TDD, dir).status, 0);
  rmSync(dir, { recursive: true, force: true });
});

test("an exemption must name the file and give a reason, in a commit message trailer", () => {
  const dir = repo();
  write(dir, "src/lib/math/add.ts", "export const add = (x: number, y: number) => x + y;\n");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "Rename parameters\n\nTDD-exempt: src/lib/math/add.ts - rename only, add.test.ts covers it unchanged");
  assert.equal(run(CHECK_TDD, dir).status, 0);
  // The twin: a trailer without a reason does not count.
  const bare = repo();
  write(bare, "src/lib/math/add.ts", "export const add = (x: number, y: number) => x + y;\n");
  git(bare, "add", "-A");
  git(bare, "commit", "-q", "-m", "Rename\n\nTDD-exempt: src/lib/math/add.ts");
  assert.equal(run(CHECK_TDD, bare).status, 1);
  rmSync(dir, { recursive: true, force: true });
  rmSync(bare, { recursive: true, force: true });
});

test("outside CI, with nothing to compare against it says so and passes", () => {
  const dir = repo();
  const r = run(CHECK_TDD, dir, { TDD_BASE: "no-such-ref" });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /skipped/i);
  rmSync(dir, { recursive: true, force: true });
});


const fresh = (setup) => {
  const dir = repo();
  setup(dir);
  commit(dir, "base for case");
  git(dir, "branch", "-f", "main", "HEAD");
  return dir;
};

test("counts a module exactly two imports from a changed test, and not three", () => {
  const dir = fresh((d) => {
    write(d, "src/lib/hop/c.ts", "export const c = 1;\n");
    write(d, "src/lib/hop/b.ts", 'export { c as b } from "./c";\n');
    write(d, "src/lib/hop/a.ts", 'export { b as a } from "./b";\n');
  });
  write(dir, "src/lib/hop/b.ts", 'export { c as b } from "./c";\nexport const two = 2;\n');
  write(dir, "src/lib/hop/c.ts", "export const c = 3;\n");
  write(dir, "src/lib/hop/x.test.ts", 'import { a } from "./a";\nit("a", () => a);\n');
  commit(dir, "two and three hops");
  const r = run(CHECK_TDD, dir);
  assert.equal(r.status, 1);
  assert.doesNotMatch(r.stdout + r.stderr, /hop\/b\.ts/);
  assert.match(r.stdout + r.stderr, /hop\/c\.ts/);
  rmSync(dir, { recursive: true, force: true });
});

test("a test file changed only by a blank line, a rename or an import type does not count", () => {
  const dir = fresh((d) => {
    write(d, "src/lib/t/m.ts", "export const m = 1;\nexport type T = number;\n");
    write(d, "src/lib/t/other.test.ts", 'import { m } from "./m";\nit("m", () => m);\n');
  });
  write(dir, "src/lib/t/m.ts", "export const m = 2;\nexport type T = number;\n");
  write(dir, "src/lib/t/other.test.ts", 'import { m } from "./m";\nit("m", () => m);\n\n');
  write(dir, "src/lib/t/typeonly.test.ts", 'import type { T } from "./m";\nconst t: T = 1;\nit("t", () => t);\n');
  commit(dir, "blank line and a type import");
  assert.equal(run(CHECK_TDD, dir).status, 1);
  // The twin: a real added line in a test that imports the module counts.
  write(dir, "src/lib/t/other.test.ts", 'import { m } from "./m";\nit("m", () => m);\nit("m again", () => m);\n');
  commit(dir, "a real case");
  assert.equal(run(CHECK_TDD, dir).status, 0);
  rmSync(dir, { recursive: true, force: true });
});

test("an exemption counts only for the file it names, with a reason of ten characters", () => {
  const dir = repo();
  write(dir, "src/lib/math/add.ts", "export const add = (x: number, y: number) => x + y;\n");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "Rename\n\nTDD-exempt: src/lib/math/other.ts - rename only, tests unchanged");
  assert.equal(run(CHECK_TDD, dir).status, 1);
  git(dir, "commit", "-q", "--allow-empty", "-m", "Short\n\nTDD-exempt: src/lib/math/add.ts - short");
  assert.equal(run(CHECK_TDD, dir).status, 1);
  git(dir, "commit", "-q", "--allow-empty", "-m", "Long\n\nTDD-exempt: src/lib/math/add.ts - rename only, tests unchanged");
  const r = run(CHECK_TDD, dir);
  assert.equal(r.status, 0);
  // The reviewer sees every exemption used.
  assert.match(r.stdout, /exempt.*src\/lib\/math\/add\.ts/i);
  rmSync(dir, { recursive: true, force: true });
});

test("resolves the core alias, index files, .js specifiers and block comments as the app does", () => {
  const dir = fresh((d) => {
    write(d, "src/core/hooks/useX.ts", "export const useX = 1;\n");
    write(d, "src/ui/panel/index.tsx", "export const Panel = 1;\n");
    write(d, "src/venue/chain.ts", "export const chain = 1;\n");
    write(d, "src/lib/c/z.ts", "export const z = 1;\n");
  });
  write(dir, "src/core/hooks/useX.ts", "export const useX = 2;\n");
  write(dir, "src/ui/panel/index.tsx", "export const Panel = 2;\n");
  write(dir, "src/venue/chain.ts", "export const chain = 2;\n");
  write(dir, "src/lib/c/z.ts", "export const z = 2;\n");
  write(dir, "src/app.test.ts", 'import { useX } from "@orderbook/core/hooks/useX";\nimport { Panel } from "@/ui/panel";\nimport { chain } from "./venue/chain.js";\n/* import { z } from "@/lib/c/z"; */\nit("x", () => [useX, Panel, chain]);\n');
  commit(dir, "aliases");
  const r = run(CHECK_TDD, dir);
  assert.equal(r.status, 1);
  const out = r.stdout + r.stderr;
  assert.match(out, /src\/lib\/c\/z\.ts/);
  for (const reached of ["useX.ts", "panel/index.tsx", "venue/chain.ts"]) assert.doesNotMatch(out, new RegExp(reached.replace(/[./]/g, "\\$&")));
  rmSync(dir, { recursive: true, force: true });
});

test("checks .js and .jsx under src, renamed modules, and work not yet committed", () => {
  const dir = repo();
  write(dir, "src/lib/legacy/old.js", "export const old = 1;\n");
  git(dir, "mv", "src/lib/math/add.ts", "src/lib/math/sum.ts");
  commit(dir, "js file and a renamed module");
  let out = run(CHECK_TDD, dir);
  assert.equal(out.status, 1);
  assert.match(out.stdout + out.stderr, /old\.js/);
  rmSync(dir, { recursive: true, force: true });
  const wip = repo();
  write(wip, "src/lib/math/add.ts", "export const add = (a: number, b: number) => a - b;\n");
  out = run(CHECK_TDD, wip);
  assert.equal(out.status, 1, "uncommitted changes are checked too");
  rmSync(wip, { recursive: true, force: true });
});

test("in CI, a missing base fails instead of passing quietly, unless the run says to skip", () => {
  const dir = repo();
  assert.equal(run(CHECK_TDD, dir, { TDD_BASE: "no-such-ref", CI: "true" }).status, 1);
  const skip = run(CHECK_TDD, dir, { TDD_BASE: "", TDD_SKIP: "push to main: checked on its pull request", CI: "true" });
  assert.equal(skip.status, 0);
  assert.match(skip.stdout, /skipped/i);
  rmSync(dir, { recursive: true, force: true });
});

const BODY_OK = `Level: MONEY - adds an amount

## Stories
A3

## Red run
\`npx vitest run src/lib/x.test.ts\`: 2 failed (module not found)

## Green run
tsc clean, 4002 tests passed

## Mutation probes
- flipped the comparison in x.ts:12: 1 test failed; restored
`;

test("a pull request body with a red run and mutation probes passes", () => {
  const r = spawnSync("bash", [CHECK_PR], { encoding: "utf8", env: { ...process.env, PR_BODY: BODY_OK } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("a pull request body missing a section, or leaving it as the template's placeholder, fails", () => {
  const missing = BODY_OK.replace(/## Mutation probes[\s\S]*/, "");
  const placeholder = BODY_OK.replace(/(## Red run\n)[^#]*/, "$1<!-- paste the failing run -->\n\n");
  for (const body of [missing, placeholder, ""]) {
    const r = spawnSync("bash", [CHECK_PR], { encoding: "utf8", env: { ...process.env, PR_BODY: body } });
    assert.equal(r.status, 1, body);
  }
});

test("a placeholder over several lines, sections inside a comment, or n/a do not count", () => {
  const multi = BODY_OK.replace(/(## Mutation probes\n)[\s\S]*/, "$1<!--\nlist each break\nhere\n-->\n");
  const hidden = "<!--\n## Red run\nx\n## Mutation probes\ny\n-->\n";
  const na = BODY_OK.replace(/(## Mutation probes\n)[\s\S]*/, "$1n/a\n");
  for (const body of [multi, hidden, na]) {
    const r = spawnSync("bash", [CHECK_PR], { encoding: "utf8", env: { ...process.env, PR_BODY: body } });
    assert.equal(r.status, 1, body);
  }
  // The twins: real text between two comments on one line, CRLF line ends, and a long body pass.
  const between = BODY_OK.replace(/(## Red run\n)[^#]*/, "$1<!-- a --> 2 failed before the change <!-- b -->\n\n");
  const crlf = BODY_OK.replace(/\n/g, "\r\n");
  const long = BODY_OK + "\n## Notes\n" + "x".repeat(60000) + "\n";
  for (const body of [between, crlf, long]) {
    const r = spawnSync("bash", [CHECK_PR], { encoding: "utf8", env: { ...process.env, PR_BODY: body } });
    assert.equal(r.status, 0, (r.stdout + r.stderr).slice(0, 300));
  }
});

test("a docs-only pull request may say so instead", () => {
  const body = "Level: MONEY - a rule for the checks\n\n## Stories\nnone\n\n## Red run\nNo code changed (docs only).\n\n## Mutation probes\nNo code changed (docs only).\n";
  const r = spawnSync("bash", [CHECK_PR], { encoding: "utf8", env: { ...process.env, PR_BODY: body } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

const evidenceLine = (red, testFile = "src/lib/math/add.test.ts", source = "src/lib/math/add.ts") =>
  `- TDD-red: ${red} | ${testFile} | ${source}\n`;

function review(dir, body = BODY_OK) {
  return spawnSync("bash", [CHECK_PR, "main", "HEAD"], {
    cwd: dir, encoding: "utf8", env: { ...process.env, PR_BODY: body },
  });
}

test("a behavior PR requires a green run under the exact heading", () => {
  for (const heading of ["## Notes", "## Green runners"]) {
    const result = spawnSync("bash", [CHECK_PR], {
      encoding: "utf8", env: { ...process.env, PR_BODY: BODY_OK.replace("## Green run", heading) },
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Green run/);
  }
});

test("a docs-only declaration is checked against the PR diff, including deletions", (t) => {
  const dir = repo();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const docs = "Level: MONEY - a rule for the checks\n## Red run\nNo code changed (docs only).\n## Mutation probes\nNo code changed (docs only).\n";
  write(dir, "docs/notes.md", "Sprint notes\n");
  commit(dir, "notes");
  assert.equal(review(dir, docs).status, 0);
  write(dir, "package.json", '{"scripts":{"test":"node --test"}}\n');
  commit(dir, "change the test command");
  assert.equal(review(dir, docs).status, 1, "configuration also makes this a code PR");
  git(dir, "rm", "-q", "package.json");
  git(dir, "rm", "-q", "src/lib/math/add.ts");
  commit(dir, "remove an operation");
  assert.equal(review(dir, docs).status, 1);
});

test("every changed implementation needs a test checkpoint before its fix", (t) => {
  const dir = repo();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  write(dir, "src/lib/math/add.test.ts", 'import { add } from "./add";\nit("adds", () => expect(add(1, 2)).toBe(3));\n');
  commit(dir, "capture a failing assertion");
  const red = git(dir, "rev-parse", "HEAD").trim();
  write(dir, "src/lib/math/add.ts", "export const add = (a: number, b: number) => a + b + 0;\n");
  commit(dir, "implement");
  const green = git(dir, "rev-parse", "HEAD").trim();
  for (const [name, record] of [
    ["missing", "Sprint record\n"],
    ["reuses the base", evidenceLine(git(dir, "rev-parse", "main").trim())],
    ["after implementation", evidenceLine(green)],
    ["unrelated test", evidenceLine(red, "src/lib/math/other.test.ts")],
    ["non-test", evidenceLine(red, "README.md")],
    ["uncovered source", evidenceLine(red, "src/lib/math/add.test.ts", "src/other.ts")],
  ]) {
    assert.equal(review(dir, BODY_OK + record).status, 1, name);
  }
  const body = BODY_OK + evidenceLine(red);
  const passing = review(dir, body);
  assert.equal(passing.status, 0, passing.stderr + passing.stdout);

  write(dir, "scripts/format.mjs", "export const format = String;\n");
  commit(dir, "untested tool");
  assert.equal(review(dir, body).status, 1, "tooling behavior also requires evidence");
});

test("a test and its implementation in one commit cannot be its red checkpoint", (t) => {
  const dir = repo();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  write(dir, "src/lib/math/add.test.ts", 'it("adds", () => expect(1 + 2).toBe(3));\n');
  write(dir, "src/lib/math/add.ts", "export const add = (a, b) => a + b;\n");
  commit(dir, "together");
  const red = git(dir, "rev-parse", "HEAD").trim();
  write(dir, "src/lib/math/add.ts", "export const add = (a, b) => (a + b);\n");
  commit(dir, "later change");
  assert.equal(review(dir, BODY_OK + evidenceLine(red)).status, 1);
});

test("browser tests can prove a layout change, and a byte-identical move needs no new red run", (t) => {
  const dir = repo();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  write(dir, "e2e/layout/header.spec.ts", 'test("fits", async () => expect(await width()).toBe(320));\n');
  commit(dir, "capture a browser regression");
  const red = git(dir, "rev-parse", "HEAD").trim();
  git(dir, "mv", "src/lib/math/add.ts", "src/lib/math/sum.ts");
  write(dir, "src/index.css", ".header { flex-wrap: wrap; }\n");
  commit(dir, "fix and move");
  const result = review(dir, BODY_OK + evidenceLine(red, "e2e/layout/header.spec.ts", "src/index.css"));
  assert.equal(result.status, 0, result.stderr + result.stdout);
});

test("editing historical sprint notes does not require replaying an old checkpoint", (t) => {
  const dir = repo();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  write(dir, "docs/SPRINTS.md", evidenceLine("abcdef0"));
  commit(dir, "old notes");
  git(dir, "branch", "-f", "main", "HEAD");
  write(dir, "docs/SPRINTS.md", evidenceLine("abcdef0", "src/old.test.ts", "src/old.ts"));
  commit(dir, "correct an old documentation path");
  const result = review(dir);
  assert.equal(result.status, 0, result.stderr);
});

test("formatting whitespace is allowed after an exact phase heading", () => {
  const result = spawnSync("bash", [CHECK_PR], {
    encoding: "utf8", env: { ...process.env, PR_BODY: BODY_OK.replace("## Red run\n", "## Red run  \n") },
  });
  assert.equal(result.status, 0, result.stderr);
});

test("the red commits are read from the description, not from docs/SPRINTS.md or a comment", (t) => {
  const { dir, red } = redThenGreen(t);
  write(dir, "docs/SPRINTS.md", evidenceLine(red));
  commit(dir, "a row in the old place");
  const old = review(dir);
  assert.equal(old.status, 1);
  assert.ok(old.stderr.includes("src/lib/math/add.ts") && !old.stderr.includes("SPRINTS"), old.stderr);
  assert.equal(review(dir, `${BODY_OK}<!--\n${evidenceLine(red)}-->\n`).status, 1);
  const now = review(dir, (BODY_OK + evidenceLine(red)).replace(/\n/g, "\r\n"));
  assert.equal(now.status, 0, now.stderr);
});

// The three levels (docs/HANDOVER.md section 7). MONEY_FILE is on the list in scripts/moneyPaths.mjs.
const MONEY_FILE = "src/lib/amount/round.ts";
const level = (line) => `${line}\n\n## What changed\nIt says so.\n\n## Green run\n12 tests passed\n`;
const LIGHT = level("Level: LIGHT - only the words on the button");
const NORMAL = level("Level: NORMAL - a list that shows server data");
const start = (t) => {
  const dir = repo();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};
const redThenGreen = (t, source = "src/lib/math/add.ts", testFile = "src/lib/math/add.test.ts") => {
  const dir = start(t);
  write(dir, testFile, 'it("adds", () => expect(1 + 2).toBe(4));\n');
  commit(dir, "red");
  const red = git(dir, "rev-parse", "HEAD").trim();
  write(dir, source, "export const changed = 1;\n");
  commit(dir, "green");
  return { dir, red };
};
/** Both checks as CI runs them: one inside the guards, one on the description. */
const both = (dir, body) => [
  run(CHECK_TDD, dir, { CI: "true", PR_BODY: body }), review(dir, body),
].map((r) => ({ status: r.status, text: r.stdout + r.stderr }));

test("a MONEY change without a failing-first test fails", (t) => {
  const dir = start(t);
  write(dir, MONEY_FILE, "export const round = Math.floor;\n");
  commit(dir, "no test");
  for (const r of both(dir, BODY_OK)) { assert.equal(r.status, 1); assert.ok(r.text.includes(MONEY_FILE), r.text); }
  write(dir, "src/lib/amount/round.test.ts", 'import { round } from "./round";\nit("rounds", () => expect(round(1.5)).toBe(1));\n');
  commit(dir, "a test that came later");
  const sha = git(dir, "rev-parse", "HEAD").trim();
  const late = review(dir, BODY_OK + evidenceLine(sha, "src/lib/amount/round.test.ts", MONEY_FILE));
  assert.equal(late.status, 1, "the test did not come first");
});

test("a MONEY change with its red run first passes", (t) => {
  const { dir, red } = redThenGreen(t, MONEY_FILE, "src/lib/amount/round.test.ts");
  for (const r of both(dir, BODY_OK + evidenceLine(red, "src/lib/amount/round.test.ts", MONEY_FILE))) assert.equal(r.status, 0, r.text);
});

for (const [name, body] of [["LIGHT", LIGHT], ["NORMAL", NORMAL]]) {
  test(`a MONEY change labelled ${name} is held to the strict checks, which name the file`, (t) => {
    const dir = start(t);
    write(dir, MONEY_FILE, "export const round = Math.floor;\n");
    commit(dir, "it looks small");
    for (const r of both(dir, body)) { assert.equal(r.status, 1, r.text); assert.ok(r.text.includes(MONEY_FILE), r.text); }
  });
  test(`moving, deleting or only testing a MONEY file cannot be ${name}`, (t) => {
    for (const change of [
      (dir) => git(dir, "mv", MONEY_FILE, "src/lib/lists/round.ts"),
      (dir) => git(dir, "rm", "-q", MONEY_FILE),
      (dir) => git(dir, "rm", "-q", "src/lib/amount/round.test.ts"),
    ]) {
      const dir = start(t);
      git(dir, "checkout", "-q", "main");
      write(dir, MONEY_FILE, "export const round = Math.floor;\n");
      write(dir, "src/lib/amount/round.test.ts", 'it("rounds", () => expect(1).toBe(1));\n');
      write(dir, "src/lib/lists/keep.ts", "export {};\n");
      commit(dir, "main has it");
      git(dir, "checkout", "-q", "work");
      git(dir, "rebase", "-q", "main");
      change(dir);
      commit(dir, "change");
      const r = review(dir, body);
      assert.equal(r.status, 1, r.stdout);
      assert.match(r.stderr, /src\/lib\/amount\/round/);
      if (existsSync(join(dir, "src/lib/lists/round.ts"))) assert.equal(both(dir, body)[0].status, 1, "check-tdd sees the move too");
    }
  });
}

test("a NORMAL change without a test fails, and passes with one in any order", (t) => {
  const dir = start(t);
  write(dir, "src/lib/math/add.ts", "export const add = (a: number, b: number) => a + b + 0;\n");
  commit(dir, "source first");
  const [tdd] = both(dir, NORMAL);
  assert.equal(tdd.status, 1);
  assert.match(tdd.text, /NORMAL/);
  write(dir, "src/lib/other.test.ts", 'it("is about something else", () => expect(1).toBe(1));\n');
  commit(dir, "a test that reaches nothing here");
  assert.equal(both(dir, NORMAL)[0].status, 1);
  write(dir, "src/lib/math/add.test.ts", 'import { add } from "./add";\nit("adds", () => expect(add(1, 2)).toBe(3));\n');
  commit(dir, "test it after");
  for (const r of both(dir, NORMAL)) assert.equal(r.status, 0, r.text);
});

test("a NORMAL change may be proven by a browser test, or exempt with a reason", (t) => {
  const browser = start(t);
  write(browser, "src/lib/math/add.ts", "export const add = Number;\n");
  write(browser, "e2e/layout/add.spec.ts", 'test("adds", async () => expect(await sum()).toBe(3));\n');
  commit(browser, "with a browser test");
  assert.equal(both(browser, NORMAL)[0].status, 0);
  const moved = start(t);
  write(moved, "src/lib/math/add.ts", "export const add = (a: number, b: number) => b + a;\n");
  commit(moved, "tidy\n\nTDD-exempt: src/lib/math/add.ts - same sum, add.test.ts covers it");
  assert.equal(both(moved, NORMAL)[0].status, 0);
});

test("a NORMAL change outside the modules still needs a changed test", (t) => {
  const dir = start(t);
  write(dir, "src/index.css", "a { color: red; }\n");
  commit(dir, "style that carries meaning");
  assert.equal(both(dir, NORMAL)[0].status, 1);
});

test("a real LIGHT change passes with no test and no evidence", (t) => {
  const dir = start(t);
  write(dir, "src/index.css", "a { color: red; }\n");
  write(dir, "src/copy/home.ts", 'export const HOME = "Hello";\n');
  write(dir, "src/components/common/Card.tsx", "export const Card = () => null;\n");
  write(dir, "docs/notes.md", "words\n");
  write(dir, "src/venue/README.md", "words about the venue\n");
  commit(dir, "words and looks");
  for (const r of both(dir, LIGHT)) assert.equal(r.status, 0, r.text);
});

test("without a level, or with one nobody can read, a change is MONEY and the description fails", (t) => {
  const dir = start(t);
  write(dir, "src/components/common/Card.tsx", "export const Card = () => null;\n");
  commit(dir, "words and looks");
  for (const line of ["", "Level:", "Level: SMALL - it is small enough", "<!-- Level: LIGHT - only the words -->", "<!--\nLevel: LIGHT - only the words\n-->", "<!--\nLevel: LIGHT - only the words", "The Level: LIGHT - only the words"]) {
    const [tdd, body] = both(dir, level(line));
    assert.equal(tdd.status, 1, line);
    assert.equal(body.status, 1, line);
    assert.match(body.text, /Level:/, line);
  }
});

test("a level needs its reason, and the highest of two levels counts", (t) => {
  const dir = start(t);
  write(dir, "docs/notes.md", "words\n");
  commit(dir, "words");
  for (const line of ["Level: LIGHT", "Level: LIGHT -", "Level: LIGHT - docs"]) assert.equal(review(dir, level(line)).status, 1, line);
  assert.equal(review(dir, level("**Level:** LIGHT - only the words changed")).status, 0);
  assert.equal(review(dir, level("Level: LIGHT - only the words changed\nLevel: MONEY - and an amount")).status, 1);
});

test("a NORMAL description says what passed", () => {
  const ask = (body) => spawnSync("bash", [CHECK_PR], { encoding: "utf8", env: { ...process.env, PR_BODY: body } });
  assert.equal(ask(NORMAL).status, 0);
  const without = ask(NORMAL.replace(/## Green run[\s\S]*/, ""));
  assert.equal(without.status, 1);
  assert.match(without.stderr, /Green run/);
});

test("a branch cannot take a file off the list and then change it", (t) => {
  const dir = start(t);
  git(dir, "checkout", "-q", "main");
  write(dir, "scripts/moneyPaths.mjs", 'export const isMoneyPath = (path) => path === "src/lib/math/add.ts";\n');
  commit(dir, "main lists one more file");
  git(dir, "checkout", "-q", "work");
  git(dir, "rebase", "-q", "main");
  write(dir, "src/lib/math/add.ts", "export const add = Number;\n");
  commit(dir, "change it");
  for (const r of both(dir, LIGHT)) { assert.equal(r.status, 1, r.text); assert.ok(r.text.includes("src/lib/math/add.ts"), r.text); }
});

test("work not yet committed raises the level too, also under a name with other letters", (t) => {
  for (const file of [MONEY_FILE, "src/lib/amount/arrondi\u00e9.ts"]) {
    const dir = start(t);
    write(dir, file, "export const round = Math.floor;\n");
    const before = run(CHECK_TDD, dir, { PR_BODY: LIGHT });
    assert.equal(before.status, 1, file);
    commit(dir, "now it is committed");
    const after = run(CHECK_TDD, dir, { PR_BODY: LIGHT });
    assert.equal(after.status, 1, file);
    assert.ok((after.stdout + after.stderr).includes(file), after.stdout + after.stderr);
  }
});

test("a LIGHT change cannot delete, skip or narrow a test", (t) => {
  for (const [name, change] of [
    ["delete", (dir) => git(dir, "rm", "-q", "src/lib/math/add.test.ts")],
    ["skip", (dir) => write(dir, "src/lib/math/add.test.ts", 'import { add } from "./add";\nit.skip("adds", () => add(1, 2));\n')],
    ["only", (dir) => write(dir, "src/lib/math/add.test.ts", 'import { add } from "./add";\nit.only("adds", () => add(1, 2));\n')],
  ]) {
    const dir = start(t);
    change(dir);
    commit(dir, name);
    const [tdd] = both(dir, LIGHT);
    assert.equal(tdd.status, 1, name);
    assert.ok(tdd.text.includes("src/lib/math/add.test.ts"), tdd.text);
  }
  const moved = start(t);
  git(moved, "mv", "src/lib/math/add.test.ts", "src/lib/math/sum.test.ts");
  commit(moved, "move it");
  assert.equal(both(moved, LIGHT)[0].status, 0);
});

test("CI gives the description to both checks", () => {
  const ci = readFileSync(resolve(here, "../.github/workflows/ci.yml"), "utf8");
  for (const step of ["yarn guards", "bash scripts/check-pr-body.sh"]) {
    const text = ci.slice(ci.indexOf(`run: ${step}`)).split(/\n {6}- |\n\n/)[0];
    assert.match(text, /PR_BODY: \$\{\{ github\.event\.pull_request\.body \}\}/, step);
  }
});

// Every level keeps its tests, and LIGHT covers words and looks only (#409).
const MONEY_TEST = "src/lib/amount/round.test.ts", TRADING = "e2e/tests/30-trading.spec.ts";
const asserting = (n) => `it("adds up", () => {\n${Array.from({ length: n }, (_, i) => `  expect(${i}).toBe(${i});`).join("\n")}\n});\n`;
/** A branch from a main that already has these files. */
const from = (t, files) => {
  const dir = start(t);
  git(dir, "checkout", "-q", "main");
  for (const [path, text] of Object.entries(files)) write(dir, path, text);
  commit(dir, "main has it");
  git(dir, "checkout", "-q", "work");
  git(dir, "rebase", "-q", "main");
  return dir;
};
const tdd = (dir, body) => { const r = run(CHECK_TDD, dir, { CI: "true", PR_BODY: body }); return { status: r.status, text: r.stdout + r.stderr }; };
const refuses = (dir, body, file) => { const r = tdd(dir, body); assert.equal(r.status, 1, r.text); assert.ok(r.text.includes(file), r.text); return r; };
const accepts = (dir, body) => { const r = tdd(dir, body); assert.equal(r.status, 0, r.text); return r; };
const reason = (file, why = "the page it tested is gone") => `clean up\n\nTest-removed: ${file} - ${why}`;

test("deleting a money test with no source change fails", (t) => {
  const dir = from(t, { [MONEY_FILE]: "export const round = 1;\n", [MONEY_TEST]: asserting(2) });
  git(dir, "rm", "-q", MONEY_TEST);
  refuses(dir, BODY_OK, MONEY_TEST);
  commit(dir, "clean up");
  for (const body of [BODY_OK, NORMAL, LIGHT]) refuses(dir, body, MONEY_TEST);
});

test("a NORMAL change that deletes a browser test fails, also with a new test elsewhere", (t) => {
  const dir = from(t, { [TRADING]: asserting(2) });
  git(dir, "rm", "-q", TRADING);
  write(dir, "src/lib/math/add.ts", "export const add = Number;\n");
  write(dir, "src/lib/math/add.test.ts", 'import { add } from "./add";\nit("adds", () => expect(add(1)).toBe(1));\n');
  commit(dir, "clean up");
  refuses(dir, NORMAL, TRADING);
});

for (const [name, text] of [
  ["it.skip", 'it.skip("adds up", () => { expect(1).toBe(1); });\n'],
  ["describe.only", 'describe.only("sums", () => { it("adds up", () => { expect(1).toBe(1); }); });\n'],
  ["it.todo", 'it("adds up", () => { expect(1).toBe(1); });\nit.todo("takes away");\n'],
  ["test.fixme", 'test.fixme("adds up", () => { expect(1).toBe(1); });\n'],
  ["test.describe.skip", 'test.describe.skip("sums", () => { it("adds up", () => { expect(1).toBe(1); }); });\n'],
  ["a skip on its own line", 'it\n  .skip("adds up", () => { expect(1).toBe(1); });\n'],
  ["a skip in brackets", 'it["skip"]("adds up", () => { expect(1).toBe(1); });\n'],
  ["it.skipIf", 'it.skipIf(true)("adds up", () => { expect(1).toBe(1); });\n'],
  ["xit", 'xit("adds up", () => { expect(1).toBe(1); });\n'],
  ["a test that is meant to fail", 'it.fail("adds up", () => { expect(1).toBe(1); });\n'],
  ["a skip from inside", 'it("adds up", (t) => { t.skip(); expect(1).toBe(1); });\n'],
  ["a skip option", 'it("adds up", { skip: true }, () => { expect(1).toBe(1); });\n'],
]) {
  test(`${name} fails in a money test and in a browser test`, (t) => {
    const dir = from(t, { [MONEY_TEST]: 'it("adds up", () => { expect(1).toBe(1); });\n' });
    write(dir, MONEY_TEST, text);
    commit(dir, "quiet it");
    refuses(dir, BODY_OK, MONEY_TEST);
    const browser = from(t, { [TRADING]: 'it("adds up", () => { expect(1).toBe(1); });\n' });
    write(browser, TRADING, text);
    commit(browser, "quiet it");
    refuses(browser, NORMAL, TRADING);
  });
}

test("a skip that was there stays, and words about skipping are not a skip", (t) => {
  const old = 'it.skip("waits for the chain", () => { expect(1).toBe(1); });\n';
  const dir = from(t, { [TRADING]: old });
  write(dir, TRADING, `${old}// it.only("a note")\nit("says it.skip(1) in words", () => { expect("it.only(").toBe("it.only("); expect(it.only).toBeDefined(); });\n`);
  commit(dir, "add one");
  accepts(dir, NORMAL);
  write(dir, TRADING, 'it("waits for the chain", () => { expect(1).toBe(1); });\nit.skip("another", () => { expect(1).toBe(1); });\n');
  commit(dir, "swap the skip");
  refuses(dir, NORMAL, TRADING);
});

test("a change that strips assertions fails at every level, however they are written", (t) => {
  for (const [name, text] of [
    ["fewer", asserting(1)],
    ["commented out", asserting(2).replace("  expect(1)", "  // expect(1)")],
    ["in a comment block", asserting(2).replace("  expect(1).toBe(1);", "  /* expect(1).toBe(1); */")],
    ["in a string", asserting(2).replace("expect(1).toBe(1)", '"expect(1).toBe(1)"')],
    ["without a matcher", asserting(2).replace("expect(1).toBe(1)", "expect(1)")],
  ]) {
    const dir = from(t, { "src/copy/words.test.ts": asserting(2) });
    write(dir, "src/copy/words.test.ts", text);
    commit(dir, name);
    for (const body of [LIGHT, NORMAL, BODY_OK]) refuses(dir, body, "src/copy/words.test.ts");
  }
  for (const [file, before, after] of [
    ["scripts/tool.test.mjs", "assert.equal(1, 1);\nassert(true);\n", "assert.equal(1, 1);\n"],
    ["deploy/tests/test_switch.py", "self.assertEqual(1, 1)\nself.assertTrue(1)\n", "self.assertEqual(1, 1)\n# self.assertTrue(1)\n"],
  ]) {
    const dir = from(t, { [file]: before });
    write(dir, file, after);
    commit(dir, "strip it");
    refuses(dir, BODY_OK, file);
  }
});

test("a test may be rewritten when it asserts as much", (t) => {
  const dir = from(t, { [TRADING]: asserting(2) });
  write(dir, TRADING, asserting(2).replaceAll("toBe", "toEqual"));
  commit(dir, "say it better");
  accepts(dir, NORMAL);
});

test("a test may move unchanged at any level, but not out of the reach of its runner", (t) => {
  const moved = from(t, { [TRADING]: asserting(2) });
  git(moved, "mv", TRADING, "e2e/tests/31-trading.spec.ts");
  commit(moved, "move it");
  for (const body of [LIGHT, BODY_OK]) accepts(moved, body);
  assert.equal(review(moved, LIGHT.replace(/## Green run[\s\S]*/, "")).status, 0, "it is still LIGHT");
  write(moved, "src/lib/math/add.ts", "export const add = Number;\n");
  commit(moved, "and change something");
  assert.match(refuses(moved, NORMAL, "check-tdd").text, /needs a test/);
  for (const to of ["e2e/tests/30-trading.txt", "docs/30-trading.spec.ts", "e2e/old/30-trading.spec.ts", "e2e/tests/trading.spec.ts", "e2e/layout/30-trading.spec.ts"]) {
    const lost = from(t, { [TRADING]: asserting(2) });
    mkdirSync(dirname(join(lost, to)), { recursive: true });
    git(lost, "mv", TRADING, to);
    commit(lost, "move it away");
    refuses(lost, NORMAL, TRADING);
  }
  for (const [file, to, text] of [
    ["src/lib/theme.test.ts", "src/lib/theme.spec.ts", asserting(2)],
    ["deploy/tests/test_switch.py", "deploy/tests/switch_cases.py", "self.assertEqual(1, 1)\n"],
  ]) {
    const lost = from(t, { [file]: text });
    git(lost, "mv", file, to);
    commit(lost, "rename it");
    refuses(lost, NORMAL, file);
  }
  const edited = from(t, { [TRADING]: asserting(9) });
  git(edited, "mv", TRADING, "e2e/tests/31-trading.spec.ts");
  write(edited, "e2e/tests/31-trading.spec.ts", asserting(8));
  commit(edited, "move it and drop one");
  refuses(edited, NORMAL, "30-trading.spec.ts");
});

test("a removal with its reason passes and is printed, and a money one asks for the Fable reviewer", (t) => {
  const plain = from(t, { [TRADING]: asserting(2) });
  git(plain, "rm", "-q", TRADING);
  commit(plain, reason(TRADING));
  const shown = accepts(plain, NORMAL).text;
  assert.match(shown, /30-trading\.spec\.ts.*the page it tested is gone/);
  assert.doesNotMatch(shown, /Fable/);
  const money = from(t, { [MONEY_TEST]: asserting(2) });
  git(money, "rm", "-q", MONEY_TEST);
  commit(money, reason(MONEY_TEST));
  assert.match(accepts(money, BODY_OK).text, /round\.test\.ts.*the page it tested is gone.*Fable/s);
});

test("a reason counts for its own file, and says something", (t) => {
  for (const message of [reason("e2e/tests/31-trading.spec.ts"), reason(TRADING, "old"), "Test-removed: all of them, they were old"]) {
    const dir = from(t, { [TRADING]: asserting(2) });
    git(dir, "rm", "-q", TRADING);
    commit(dir, message);
    refuses(dir, NORMAL, TRADING);
  }
});

test("a LIGHT label on a logic change is NORMAL, and both checks name the file", (t) => {
  for (const file of ["src/lib/theme.ts", "src/lib/lists/state.js", "public/config.json", "src/lib/math/new.ts"]) {
    const dir = from(t, { "src/lib/theme.ts": "export const dark = true;\n" });
    write(dir, file, "export const dark = false;\n");
    commit(dir, "it is only the theme");
    refuses(dir, LIGHT, file);
    assert.match(review(dir, LIGHT.replace(/## Green run[\s\S]*/, "")).stderr, new RegExp(`NORMAL[\\s\\S]*${file.replace(".", "\\.")}`));
  }
  const gone = from(t, { "src/lib/theme.ts": "export const dark = true;\n" });
  git(gone, "rm", "-q", "src/lib/theme.ts");
  commit(gone, "not needed");
  refuses(gone, LIGHT, "src/lib/theme.ts");
});

const CARD = `import { T } from "@/copy/card";
import { Button } from "@/ui";
import { Limit } from "./Limit";
/** A card. */
export function Card({ open, onClose }: { open: boolean; onClose: () => void }) {
  const label = open ? T.open : T.shut;
  if (!label) return null;
  return <section className="p-2">
    <h2 className={open ? "a" : "b"}>{label}</h2>
    {open && <Button size="sm" onClick={() => onClose()}>{T.close}</Button>}
    <Limit max={100} kind="daily" onDone={onClose} />
  </section>;
}
`;
test("LIGHT covers the markup and the class names of a screen", (t) => {
  for (const [name, change] of [
    ["joined class names", (s) => s.replace('"p-2"', '{cn("p-2", open && "p-4")}')],
    ["class names", (s) => s.replace("p-2", "p-4").replace('open ? "a" : "b"', 'open ? "a" : "c"')],
    ["markup", (s) => s.replace("<h2 ", '<p id="x">{T.intro}</p><hr />\n    <h2 ').replace('size="sm"', 'size="lg"')],
    ["an icon", (s) => s.replace('import { Button } from "@/ui";', 'import { Button, Icon } from "@/ui";').replace("{label}<", "<Icon />{label}<")],
    ["a comment", (s) => s.replace("A card.", "One card.")],
  ]) {
    const dir = from(t, { "src/components/common/Card.tsx": CARD });
    write(dir, "src/components/common/Card.tsx", change(CARD));
    commit(dir, name);
    accepts(dir, LIGHT);
  }
});

test("LIGHT does not cover the logic of a screen", (t) => {
  for (const [name, change] of [
    ["a condition", (s) => s.replace("{open && <Button", "{!open && <Button")],
    ["a handler", (s) => s.replace("onClose()", "onClose(); onClose()")],
    ["a value", (s) => s.replace("open ? T.open : T.shut", "T.open")],
    ["an early return", (s) => s.replace("if (!label) return null;", "")],
    ["another handler", (s) => s.replace("onDone={onClose}", "onDone={open}")],
    ["a limit", (s) => s.replace("max={100}", "max={1000000}")],
    ["a plain setting", (s) => s.replace('kind="daily"', 'kind="none"')],
    ["where a name comes from", (s) => s.replace('from "./Limit"', 'from "./OtherLimit"')],
    ["an import that acts", (s) => 'import "./start";\n' + s],
    ["a part with logic of its own", (s) => s.replace("<h2 ", "<Limit max={1} />\n    <h2 ")],
    ["the same without a setting", (s) => s.replace("<h2 ", "<Limit />\n    <h2 ")],
    ["a part that goes", (s) => s.replace('<Limit max={100} kind="daily" onDone={onClose} />', "")],
    ["a call for a class name", (s) => s.replace('"p-2"', "{pick(open)}")],
    ["raw markup", (s) => s.replace("<h2 ", "<p dangerouslySetInnerHTML={T.raw} />\n    <h2 ")],
    ["where a link goes", (s) => s.replace("<h2 ", '<a href="/x">{T.go}</a>\n    <h2 ')],
    ["a new hook", (s) => s.replace("  const label", "  useEffect(() => { onClose(); }, []);\n  const label")],
  ]) {
    const dir = from(t, { "src/components/common/Card.tsx": CARD });
    const now = change(CARD);
    assert.notEqual(now, CARD, name);
    write(dir, "src/components/common/Card.tsx", now);
    commit(dir, name);
    refuses(dir, LIGHT, "src/components/common/Card.tsx");
  }
  for (const text of [CARD, "export const Card = () => { throw 1; };\n", "new Worker(1);\nexport const Card = () => null;\n", 'import "./start";\nexport const Card = () => null;\n']) {
    const added = start(t);
    write(added, "src/components/common/Card.tsx", text);
    commit(added, "a new screen with logic");
    refuses(added, LIGHT, "src/components/common/Card.tsx");
  }
});

test("a very large branch is read in full, and one that cannot be read fails", (t) => {
  const dir = from(t, { [TRADING]: asserting(2) });
  git(dir, "rm", "-q", TRADING);
  const long = "a-name-long-enough-to-make-the-list-of-changes-larger-than-one-megabyte-".repeat(3);
  for (let i = 0; i < 5200; i += 1) write(dir, `docs/${i}-${long.slice(0, 200)}.md`, `${i}\n`);
  commit(dir, "many documents");
  refuses(dir, LIGHT, TRADING);
  const broken = from(t, { [TRADING]: asserting(2) });
  write(broken, TRADING, asserting(1));
  commit(broken, "strip one");
  const blob = git(broken, "rev-parse", `main:${TRADING}`).trim();
  rmSync(join(broken, ".git/objects", blob.slice(0, 2), blob.slice(2)), { force: true });
  assert.match(refuses(broken, NORMAL, "check-tdd").text, /could not read/);
});

test("every test file of this repository is where a runner looks", async () => {
  const { runner } = await import("./keptTests.mjs");
  const repoRoot = resolve(here, "..");
  const all = git(repoRoot, "ls-files", "-z").split("\0").filter((path) => /\.(?:test|spec)\.[cm]?[jt]sx?$|^deploy\/tests\/test/.test(path));
  assert.ok(all.length > 350, `only ${all.length} test files found`);
  assert.deepEqual(all.filter((path) => !runner(path)), []);
});

// A change to the deploy needs its red commit too (#412).
const SWITCH = "deploy/switch-release.py", SWITCH_TEST = "deploy/tests/test_switch.py";
const deploys = (t, testText = "self.assertEqual(switch(), 2)\n", testFile = SWITCH_TEST) => {
  const dir = from(t, { [SWITCH]: "print(1)\n", [SWITCH_TEST]: "import unittest\n", "deploy/security-headers.conf": "a;\n" });
  write(dir, testFile, `import unittest\n${testText}`);
  commit(dir, "red");
  const red = git(dir, "rev-parse", "HEAD").trim();
  write(dir, SWITCH, "print(2)\n");
  commit(dir, "green");
  return { dir, red };
};

test("a change to the deploy without its red commit fails and names the file", (t) => {
  const { dir } = deploys(t);
  const r = review(dir);
  assert.equal(r.status, 1, r.stdout);
  assert.ok(r.stderr.includes(SWITCH), r.stderr);
  for (const [name, change] of [
    ["a server setting", (d) => write(d, "deploy/security-headers.conf", "b;\n")],
    ["an example of one", (d) => write(d, "deploy/nginx.conf.example", "b;\n")],
    ["a deploy file that goes", (d) => git(d, "rm", "-q", SWITCH)],
    ["a deploy file that moves away", (d) => { write(d, "tools/keep.txt", "x\n"); git(d, "mv", SWITCH, "tools/switch-release.py"); }],
    ["a deploy file with a new name", (d) => git(d, "mv", "deploy/security-headers.conf", "deploy/off.conf")],
    ["a file that moves into the deploy", (d) => git(d, "mv", "src/lib/math/add.ts", "deploy/add.ts")],
  ]) {
    const other = from(t, { [SWITCH]: "print(1)\n", "deploy/security-headers.conf": "a;\n" });
    change(other);
    commit(other, name);
    assert.equal(review(other).status, 1, name);
  }
});

test("a deploy test or an app test that came first proves a deploy change", (t) => {
  for (const file of [SWITCH_TEST, "src/config/deployNginx.test.ts"]) {
    const { dir, red } = deploys(t, undefined, file);
    const r = review(dir, BODY_OK + evidenceLine(red, file, SWITCH));
    assert.equal(r.status, 0, r.stderr);
  }
});

test("a comment in a Python test, or a file no runner reads, is not a red test", (t) => {
  const comment = deploys(t, "# self.assertEqual(switch(), 2)\n");
  assert.equal(review(comment.dir, BODY_OK + evidenceLine(comment.red, SWITCH_TEST, SWITCH)).status, 1);
  const words = deploys(t, '"""self.assertEqual(switch(), 2)"""\n');
  assert.equal(review(words.dir, BODY_OK + evidenceLine(words.red, SWITCH_TEST, SWITCH)).status, 1);
  const helper = deploys(t, undefined, "deploy/tests/rehearse.py");
  assert.equal(review(helper.dir, BODY_OK + evidenceLine(helper.red, "deploy/tests/rehearse.py", SWITCH)).status, 1);
});

test("a workflow, a deploy document and a deploy test need no row", (t) => {
  for (const file of [".github/workflows/ci.yml", "deploy/README.md", SWITCH_TEST, "deploy/tests/rehearse.py"]) {
    const dir = start(t);
    write(dir, file, "words: 1\n");
    commit(dir, "change it");
    const r = review(dir);
    assert.equal(r.status, 0, `${file}: ${r.stderr}`);
  }
});
