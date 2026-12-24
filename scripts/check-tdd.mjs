// check-tdd: a branch adds the tests that its level asks for (docs/HANDOVER.md section 7).
//
// MONEY: every source module the branch adds or changes is tested in the same branch, as below.
// NORMAL: the branch adds a test. One that reaches a changed module, or a browser test.
// LIGHT: no new test.
// Every level: no existing test is deleted, skipped or left with fewer assertions (scripts/keptTests.mjs).
// The level is the "Level:" line of the pull request, in PR_BODY. A MONEY file raises it, and without
// a line the change is MONEY (scripts/changeLevel.mjs). To check a branch before it has a pull request:
//   PR_BODY="Level: LIGHT - only the words changed" yarn guards
//
// For MONEY, a changed module passes when the branch also adds real test lines that reach it: in its own
// sibling test (x.ts and x.test.ts), or in any changed test that imports it within MAX_HOPS imports
// (a page test that renders the component). A test counts only if the branch adds a non-blank line
// to it; a rename, a blank line or an `import type` does not show behaviour.
//
// Not checked here, because another check covers them: src/copy (copy.test.ts checks every deck),
// *.d.ts, fixtures, src/test (test setup), and deleted files. Work not yet committed is checked too.
//
// A change that truly needs no new test says so in a commit message of the branch, naming the file
// and giving a reason of at least ten characters; every exemption used is printed for the reviewer:
//   TDD-exempt: src/lib/math/add.ts - rename only, add.test.ts covers it unchanged
//
// Base: TDD_BASE, else origin/main, else main. TDD_SKIP=<reason> skips with that reason (CI on a push
// to main: the pull request was checked). Without a usable base it skips locally and fails in CI.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { changeLevel, readChanges, statedLevel, withoutMovedTests } from "./changeLevel.mjs";
import { isTestFile, lostTests, removalReason } from "./keptTests.mjs";
import { isMoneyPath } from "./moneyPaths.mjs";

export const MAX_HOPS = 2;

const tryGit = (...args) => {
  try {
    // Names as they are, not as escaped bytes.
    return execFileSync("git", ["-c", "core.quotepath=off", ...args], { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }).replace(/\n$/, "");
  } catch {
    return null;
  }
};
const inCI = /^(1|true|yes)$/i.test(process.env.CI ?? "");
const stop = (why) => {
  if (inCI) {
    console.error(`check-tdd: FAIL - ${why} (in CI a branch is always compared with its base)`);
    process.exit(1);
  }
  console.log(`check-tdd: skipped - ${why}`);
  process.exit(0);
};

if (process.env.TDD_SKIP) {
  console.log(`check-tdd: skipped - ${process.env.TDD_SKIP}`);
  process.exit(0);
}
const root = tryGit("rev-parse", "--show-toplevel") ?? process.cwd();
const base = process.env.TDD_BASE || (tryGit("rev-parse", "-q", "--verify", "origin/main") ? "origin/main" : "main");
if (!tryGit("rev-parse", "-q", "--verify", `${base}^{commit}`)) stop(`no base ref '${base}' to compare against`);
const fork = tryGit("merge-base", base, "HEAD");
if (!fork) stop(`'${base}' and HEAD share no history`);

const isTest = (f) => /\.test\.[cm]?[jt]sx?$/.test(f);
const isCheckedSource = (f) =>
  /^src\/.*\.(ts|tsx|js|jsx)$/.test(f) &&
  !isTest(f) &&
  !f.endsWith(".d.ts") &&
  !f.startsWith("src/copy/") &&
  !f.startsWith("src/test/") &&
  !f.includes("/fixtures/");

// Changed files, committed or not: added, modified and renamed (the new name); never deleted.
const changed = [];
for (const line of (tryGit("diff", "--name-status", "-M", fork) ?? "").split("\n").filter(Boolean)) {
  const [status, ...paths] = line.split("\t");
  if (status.startsWith("D")) continue;
  changed.push(paths[paths.length - 1]);
}
const untracked = (tryGit("ls-files", "--others", "--exclude-standard") ?? "").split("\n").filter(Boolean);
changed.push(...untracked);

/** For what the verdict rests on: what cannot be read fails the check, here and in CI. */
const mustGit = (...args) => tryGit(...args) ?? (() => {
  console.error(`check-tdd: FAIL - git could not read the branch: git ${args.slice(0, 2).join(" ")}`);
  process.exit(1);
})();
const text = (path) => { try { return readFileSync(join(root, path), "utf8"); } catch { return null; } };
const changes = readChanges(mustGit("diff", "--name-status", "-z", "-M", "-l0", fork));
changes.push(...untracked.map((path) => ({ from: null, to: path, same: false })));
const messages = tryGit("log", "--format=%B", `${fork}..HEAD`) ?? "";

// Existing tests stay, whatever the level and whatever else the branch changes (scripts/keptTests.mjs).
const lost = lostTests(changes, (path) => mustGit("show", `${fork}:${path}`), (path) => text(path) ?? "");
const unexplained = lost.filter(({ file }) => !removalReason(messages, file));
for (const { file, what } of lost.filter((one) => !unexplained.includes(one))) {
  console.log(`check-tdd: test removed - ${file} (${what}): ${removalReason(messages, file)}`);
  if (isMoneyPath(file)) console.log("  This is a MONEY test: the Fable reviewer must accept this removal.");
}
if (unexplained.length > 0) {
  console.error("check-tdd: FAIL - existing tests stay at every level (docs/HANDOVER.md section 7):");
  for (const { file, what } of unexplained) console.error(`  ${file}: ${what}`);
  console.error("Put it back. A real removal says why in a commit message: 'Test-removed: <file> - <reason>'.");
  process.exit(1);
}

const atBothEnds = mustGit("diff", "--name-only", "--no-renames", "-z", fork).split("\0").filter(Boolean);
const { level, raisedBy } = await changeLevel(process.env.PR_BODY, withoutMovedTests([...atBothEnds, ...untracked], changes), fork, text);
const stated = statedLevel(process.env.PR_BODY)?.level ?? level;
if (stated !== level) console.log(`check-tdd: checked as ${level}, not ${stated}, because of ${raisedBy.join(", ")} (scripts/${level === "MONEY" ? "moneyPaths" : "lightChange"}.mjs)`);
if (level === "LIGHT") {
  console.log("check-tdd: OK - a LIGHT change needs no new test");
  process.exit(0);
}

const sources = [...new Set(changed.filter(isCheckedSource))];
if (level === "MONEY" && sources.length === 0) {
  console.log("check-tdd: OK - no source module changed");
  process.exit(0);
}

// A test counts when the branch adds a non-blank line to it. One that only moved adds none.
const onlyMoved = new Set(changes.filter(({ same }) => same).map(({ to }) => to));
const addsLines = (file) => {
  if (onlyMoved.has(file)) return false;
  if (untracked.includes(file)) {
    try {
      return readFileSync(join(root, file), "utf8").split("\n").some((l) => l.trim() !== "");
    } catch {
      return false;
    }
  }
  const diff = tryGit("diff", "-M", "-U0", fork, "--", file) ?? "";
  return diff.split("\n").some((l) => l.startsWith("+") && !l.startsWith("+++") && l.slice(1).trim() !== "");
};
const tests = [...new Set(changed.filter(isTest))].filter(addsLines);

// Import specifiers of a file, without comments and without type-only imports.
const SPEC = /(?:^|[\s;])(?:import|export)\s+(?!type\s)[^'"]*?from\s*['"]([^'"]+)['"]|(?:^|[\s;])import\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
const specsOf = (file) => {
  let text;
  try {
    text = readFileSync(join(root, file), "utf8");
  } catch {
    return [];
  }
  text = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
  return [...text.matchAll(SPEC)].map((m) => m[1] ?? m[2] ?? m[3]);
};

// The app's aliases (vite.config.ts), most specific first.
const ALIASES = [
  ["next/navigation", "src/shims/next-navigation.tsx"],
  ["@orderbook/core", "src/core"],
  ["@orderbook/format", "src/format"],
  ["@", "src"],
];
const EXTENSIONS = ["", ".ts", ".tsx", ".js", ".jsx", "/index.ts", "/index.tsx", "/index.js"];
const asFile = (p) => {
  const candidates = EXTENSIONS.map((e) => p + e);
  // A ".js" specifier names the TypeScript file it compiles from.
  const js = /\.jsx?$/.exec(p);
  if (js) candidates.push(p.replace(/\.js$/, ".ts").replace(/\.jsx$/, ".tsx"), p.replace(/\.jsx?$/, ".tsx"));
  for (const c of candidates) {
    const full = join(root, c);
    if (existsSync(full) && statSync(full).isFile()) return normalize(c);
  }
  return null;
};
const resolveSpec = (from, spec) => {
  const bare = spec.split("?")[0];
  if (bare.startsWith("./") || bare.startsWith("../")) return asFile(join(dirname(from), bare));
  for (const [alias, target] of ALIASES) {
    if (bare === alias) return asFile(target);
    if (bare.startsWith(`${alias}/`)) return asFile(target + bare.slice(alias.length));
  }
  return null; // a package, not ours
};

// The modules each changed test reaches within MAX_HOPS imports.
const reached = new Set();
for (const t of tests) {
  const seen = new Set();
  let frontier = [t];
  for (let hop = 0; hop < MAX_HOPS; hop++) {
    const next = [];
    for (const file of frontier) {
      for (const spec of specsOf(file)) {
        const target = resolveSpec(file, spec);
        if (target && !seen.has(target)) {
          seen.add(target);
          next.push(target);
        }
      }
    }
    frontier = next;
  }
  for (const f of seen) reached.add(f);
}

const exemptions = [];
const exempt = (file) => {
  const escaped = file.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`^TDD-exempt:\\s+${escaped}\\s+-\\s+(\\S.{9,})$`, "m").exec(messages);
  if (m) exemptions.push(`${file}: ${m[1].trim()}`);
  return Boolean(m);
};

const printExempt = () => { for (const e of exemptions) console.log(`check-tdd: exempt by commit message - ${e}`); };

if (level === "NORMAL") {
  const browser = changed.filter((f) => /\.spec\.[cm]?[jt]sx?$/.test(f)).filter(addsLines);
  const tested = browser.length > 0 || (sources.length > 0
    ? sources.some((src) => reached.has(normalize(src))) || sources.every(exempt)
    // A branch that only removes tests, each with its reason, has nothing left to test.
    : tests.length > 0 || (lost.length > 0 && changes.every(({ from, to }) => isTestFile(from ?? to))));
  printExempt();
  if (!tested) {
    console.error("check-tdd: FAIL - a NORMAL change needs a test in the same branch for its main behaviour, and none was added that reaches it (docs/HANDOVER.md section 7).");
    process.exit(1);
  }
  console.log("check-tdd: OK - a NORMAL change, with a test");
  process.exit(0);
}

const missing = sources.filter((src) => {
  const noext = src.replace(/\.(ts|tsx|js|jsx)$/, "");
  if (tests.some((t) => t.replace(/\.test\.[cm]?[jt]sx?$/, "") === noext)) return false;
  if (reached.has(normalize(src))) return false;
  return !exempt(src);
});

printExempt();
if (missing.length > 0) {
  console.error(`check-tdd: FAIL - these modules changed with no test lines added that reach them within ${MAX_HOPS} imports (docs/HANDOVER.md section 7):`);
  for (const m of missing) console.error(`  ${m}`);
  console.error("Write the failing test first. A change that needs none says so in a commit: 'TDD-exempt: <file> - <reason>'.");
  process.exit(1);
}
console.log(`check-tdd: OK - every changed module (${sources.length}) has added test lines reaching it`);
