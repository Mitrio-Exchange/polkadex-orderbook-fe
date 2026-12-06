// Tests for scripts/check-tdd.sh and scripts/check-pr-body.sh (docs/HANDOVER.md section 7).
// Each case builds a throwaway git repository, so the scripts run exactly as in CI.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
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

const BODY_OK = `## Stories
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
  const body = "## Stories\nnone\n\n## Red run\nNo code changed (docs only).\n\n## Mutation probes\nNo code changed (docs only).\n";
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
  const docs = "## Red run\nNo code changed (docs only).\n## Mutation probes\nNo code changed (docs only).\n";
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
    write(dir, "docs/SPRINTS.md", record);
    commit(dir, name);
    assert.equal(review(dir).status, 1, name);
  }
  write(dir, "docs/SPRINTS.md", evidenceLine(red));
  commit(dir, "record the red test and its implementation");
  const passing = review(dir);
  assert.equal(passing.status, 0, passing.stderr + passing.stdout);

  write(dir, "scripts/format.mjs", "export const format = String;\n");
  commit(dir, "untested tool");
  assert.equal(review(dir).status, 1, "tooling behavior also requires evidence");
});

test("a test and its implementation in one commit cannot be its red checkpoint", (t) => {
  const dir = repo();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  write(dir, "src/lib/math/add.test.ts", 'it("adds", () => expect(1 + 2).toBe(3));\n');
  write(dir, "src/lib/math/add.ts", "export const add = (a, b) => a + b;\n");
  commit(dir, "together");
  const red = git(dir, "rev-parse", "HEAD").trim();
  write(dir, "src/lib/math/add.ts", "export const add = (a, b) => (a + b);\n");
  write(dir, "docs/SPRINTS.md", evidenceLine(red));
  commit(dir, "later change");
  assert.equal(review(dir).status, 1);
});

test("browser tests can prove a layout change, and a byte-identical move needs no new red run", (t) => {
  const dir = repo();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  write(dir, "e2e/layout/header.spec.ts", 'test("fits", async () => expect(await width()).toBe(320));\n');
  commit(dir, "capture a browser regression");
  const red = git(dir, "rev-parse", "HEAD").trim();
  git(dir, "mv", "src/lib/math/add.ts", "src/lib/math/sum.ts");
  write(dir, "src/index.css", ".header { flex-wrap: wrap; }\n");
  write(dir, "docs/SPRINTS.md", evidenceLine(red, "e2e/layout/header.spec.ts", "src/index.css"));
  commit(dir, "fix and move");
  const result = review(dir);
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
