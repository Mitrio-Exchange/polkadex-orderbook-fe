// Tests for scripts/check-agent-docs.sh: every AI agent's instruction file states the
// test-first rule, so any agent working in this repository reads it (docs/HANDOVER.md section 7).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const CHECK = resolve(here, "check-agent-docs.sh");
const RULE = "No production code without a test that failed first.";

const run = (root) => spawnSync("bash", [CHECK], { encoding: "utf8", env: { ...process.env, AGENT_DOCS_ROOT: root ?? "" } });

const block = `${RULE}\nRecord the Red run and the Mutation probes. See docs/HANDOVER.md section 7.\n`;
const valid = {
  "CLAUDE.md": `# Title\n\n${block}\n${"filler\n".repeat(60)}`,
  "AGENTS.md": `# Agents\n\n${block}`,
  ".github/copilot-instructions.md": `# Copilot\n\n${block}`,
  ".cursor/rules/tdd.mdc": `---\ndescription: test-first\nalwaysApply: true\n---\n\n${block}`,
};

// A throwaway tree with every file valid, then the case's changes (null deletes a file).
const tree = (changes = {}) => {
  const dir = mkdtempSync(join(tmpdir(), "agent-docs-"));
  for (const [path, body] of Object.entries({ ...valid, ...changes })) {
    if (body === null) continue;
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), body);
  }
  return dir;
};
const check = (changes) => {
  const dir = tree(changes);
  try { return run(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
};

test("this repository's own instruction files pass", () => {
  const r = run();
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /OK/);
});

test("a tree where every file states the rule passes", () => {
  const r = check({});
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

for (const path of Object.keys(valid)) {
  test(`a missing ${path} fails and is named`, () => {
    const r = check({ [path]: null });
    assert.equal(r.status, 1);
    assert.match(r.stdout + r.stderr, new RegExp(path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  });

  test(`${path} without the rule fails`, () => {
    const r = check({ [path]: valid[path].replace(RULE, "Write tests.") });
    assert.equal(r.status, 1);
    assert.match(r.stdout + r.stderr, /failed first/);
  });

  test(`${path} without the pull request sections fails`, () => {
    const r = check({ [path]: valid[path].replace("Mutation probes", "probes") });
    assert.equal(r.status, 1);
    assert.match(r.stdout + r.stderr, /Mutation probes/);
  });
}

test("CLAUDE.md with the rule only below its first 40 lines fails, because it must be read first", () => {
  const r = check({ "CLAUDE.md": `# Title\n${"filler\n".repeat(45)}${block}` });
  assert.equal(r.status, 1);
  assert.match(r.stdout + r.stderr, /first 40 lines/);
});

test("the Cursor rule must apply to every request", () => {
  const r = check({ ".cursor/rules/tdd.mdc": valid[".cursor/rules/tdd.mdc"].replace("alwaysApply: true", "alwaysApply: false") });
  assert.equal(r.status, 1);
  assert.match(r.stdout + r.stderr, /alwaysApply/);
});

test("AGENTS.md points back to CLAUDE.md for the full rules", () => {
  // AGENTS.md is the file most non-Claude agents read; it must point back to the full rules.
  const agents = readFileSync(resolve(here, "..", "AGENTS.md"), "utf8");
  assert.match(agents, /CLAUDE\.md/);
  assert.ok(agents.includes(RULE));
});
