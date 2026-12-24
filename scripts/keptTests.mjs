// Existing tests stay at every level (docs/HANDOVER.md section 7, #409).
//
// A branch may not delete a test file, add a skip, only, todo or fixme, or leave an existing test
// with fewer assertions than it had. A test that moves unchanged is fine, as long as the same runner
// still finds it. A real removal says so in a commit message of the branch, one line for each file:
//   Test-removed: e2e/tests/40-old.spec.ts - the page it tested is gone
//
// The code is read with the TypeScript parser, so a comment or a string that only talks about a test
// does not count, and an assertion that was commented out does not either.
import { createRequire } from "node:module";

// The parser takes half a second to load, so it is loaded when there is a file to read.
let ts;
const loadParser = () => { ts ??= createRequire(import.meta.url)("typescript"); };

const SCRIPT = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
const PYTHON = /^deploy\/tests\/.*\.py$/;
export const isTestFile = (path) => SCRIPT.test(path) || PYTHON.test(path);

/*
  Where each runner looks, by name: vitest.config.ts, the Playwright configurations in e2e/, and the
  test scripts in package.json. A test that moves to a name no runner finds is lost.
*/
const RUNNERS = {
  app: /^src\/.*\.test\.tsx?$/,
  scripts: /^scripts\/[^/]+\.test\.(?:mjs|ts)$/,
  "browser journey": /^e2e\/tests\/(?:00|[1-9]\d)-[^/]*\.spec\.ts$/,
  layout: /^e2e\/layout\/[^/]+\.spec\.ts$/,
  ipfs: /^e2e\/ipfs\/[^/]+\.spec\.ts$/,
  maintenance: /^e2e\/maintenance\/[^/]+\.spec\.ts$/,
  "wallet draft": /^e2e\/wallet-draft\/[^/]+\.spec\.ts$/,
  "journey scripts": /^e2e\/scripts\/[^/]+\.test\.mjs$/,
  deploy: /^deploy\/tests\/test[^/]*\.py$/,
};
export const runner = (path) => Object.keys(RUNNERS).find((name) => RUNNERS[name].test(path)) ?? null;

const QUIET = /^(?:skip|only|todo|fixme|skipIf|runIf|fails?)$/;
const QUIET_NAME = /^(?:x(?:it|test|describe)|f(?:it|describe))$/;
const TEST_NAME = /^(?:it|test|describe|suite|bench)$/;
// What a test body is given: skip() on it stops the test from inside.
const CONTEXT = /^(?:t|ctx|context|testInfo)$/;

const nameOf = (node) => ts.isPropertyAccessExpression(node) ? node.name.text
  : ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression) ? node.argumentExpression.text : null;
/** The first name of a chain: `test` in test.describe.skip(...), `expect` in expect(x).not.toBe(y). */
const root = (node) => {
  let at = node;
  while (!ts.isIdentifier(at)) {
    if (!ts.isPropertyAccessExpression(at) && !ts.isElementAccessExpression(at) && !ts.isCallExpression(at)) return null;
    at = at.expression;
  }
  return at.text;
};

/** The assertions of a test file, and the calls that keep a test from running. */
function readScript(path, text) {
  loadParser();
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, /x$/.test(path) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  let assertions = 0;
  const quiet = [];
  const visit = (node) => {
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      // expect(x) alone checks nothing: something has to be asked of it.
      const asked = ts.isPropertyAccessExpression(node.parent) || ts.isElementAccessExpression(node.parent);
      if (ts.isIdentifier(callee) ? callee.text === "assert" || (callee.text === "expect" && asked)
        : root(callee) === "assert" ? !ts.isCallExpression(callee) : root(callee) === "expect" && /^(?:soft|poll)$/.test(nameOf(callee) ?? "") && asked) assertions += 1;
      if (ts.isIdentifier(callee) && QUIET_NAME.test(callee.text)) quiet.push(node);
      if (TEST_NAME.test(root(callee) ?? "")) {
        const options = node.arguments.filter(ts.isObjectLiteralExpression).flatMap((option) => [...option.properties]);
        if (options.some((option) => option.name && QUIET.test(option.name.getText(file).replace(/["']/g, "")) &&
          !(ts.isPropertyAssignment(option) && option.initializer.kind === ts.SyntaxKind.FalseKeyword))) quiet.push(node);
      }
    }
    const name = nameOf(node);
    // Only when it is called: expect(test.only) reads a name and keeps nothing from running.
    const used = name && (ts.isCallExpression(node.parent) || ts.isPropertyAccessExpression(node.parent)) && node.parent.expression === node;
    if (used && QUIET.test(name) && (TEST_NAME.test(root(node) ?? "") || CONTEXT.test(root(node) ?? ""))) quiet.push(node);
    ts.forEachChild(node, visit);
  };
  visit(file);
  // Named by the start of the statement, so another test that is skipped instead is seen.
  return { assertions, quiet: quiet.map((node) => {
    let at = node;
    while (at.parent && !ts.isStatement(at)) at = at.parent;
    return at.getText(file).replace(/\s+/g, " ").slice(0, 120);
  }) };
}

function readPython(text) {
  const lines = text.split("\n").map((line) => line.trim()).filter((line) => !line.startsWith("#"));
  return {
    assertions: lines.filter((line) => /\bself\.assert\w+\(|^assert\b/.test(line)).length,
    quiet: lines.filter((line) => /\bskip(?:If|Unless|Test)?\s*\(|expectedFailure|SkipTest/.test(line)),
  };
}
const read = (path, text) => (PYTHON.test(path) ? readPython(text) : readScript(path, text));

/** What a branch took from the tests. `changes` are { from, to } paths; from or to is null when it is new or gone. */
export function lostTests(changes, before, now) {
  const lost = [];
  for (const { from, to } of changes) {
    if (from && isTestFile(from) && (!to || !isTestFile(to) || runner(from) !== runner(to))) {
      lost.push({ file: from, what: to ? `moved to ${to}, where its runner does not look` : "deleted" });
      continue;
    }
    if (!to || !isTestFile(to)) continue;
    const old = from && isTestFile(from) ? read(from, before(from)) : { assertions: 0, quiet: [] };
    const next = read(to, now(to));
    const file = from ?? to;
    const known = [...old.quiet];
    const added = next.quiet.filter((text) => { const at = known.indexOf(text); if (at >= 0) known.splice(at, 1); return at < 0; });
    if (added.length) lost.push({ file, what: `keeps a test from running: ${added[0].slice(0, 60)}` });
    if (next.assertions < old.assertions) lost.push({ file, what: `${old.assertions} assertions before, ${next.assertions} now` });
  }
  return lost;
}

/** The reason a commit message gives for a file, or null. */
export function removalReason(messages, file) {
  const escaped = file.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^Test-removed:\\s+${escaped}\\s+-\\s+(\\S.{9,})$`, "m").exec(messages)?.[1].trim() ?? null;
}
