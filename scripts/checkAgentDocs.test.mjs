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
  "GEMINI.md": `# Gemini\n\n${block}`,
  ".cursor/rules/tdd.mdc": `---\ndescription: test-first\nalwaysApply: true\n---\n\n${block}`,
};
const MDC = ".cursor/rules/tdd.mdc";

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

  for (const section of ["Red run", "Mutation probes"]) {
    test(`${path} without the "${section}" section fails`, () => {
      const r = check({ [path]: valid[path].replace(section, "the section") });
      assert.equal(r.status, 1);
      assert.match(r.stdout + r.stderr, new RegExp(section));
    });
  }
}

test("a file whose rule block differs from CLAUDE.md's fails, so the copies cannot drift", () => {
  const r = check({ "AGENTS.md": valid["AGENTS.md"].replace("Record the Red run", "Record the Red run if you like") });
  assert.equal(r.status, 1);
  assert.match(r.stdout + r.stderr, /AGENTS\.md: .*differs from CLAUDE\.md/);
});

test("the same block with CRLF line ends or a byte order mark passes", () => {
  const crlf = (t) => t.replace(/\n/g, "\r\n");
  const r = check({ "AGENTS.md": crlf(valid["AGENTS.md"]), [MDC]: "\uFEFF" + crlf(valid[MDC]) });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("CLAUDE.md with the rule only below its first 40 lines fails, because it must be read first", () => {
  const r = check({ "CLAUDE.md": `# Title\n${"filler\n".repeat(45)}${block}` });
  assert.equal(r.status, 1);
  assert.match(r.stdout + r.stderr, /first 40 lines/);
});

for (const [name, body] of [
  ["says alwaysApply: false", valid[MDC].replace("alwaysApply: true", "alwaysApply: false")],
  ["says false in its front matter and true later in the body", `---\nalwaysApply: false\n---\n\n${block}\nalwaysApply: true\n---\n`],
  ["never closes its front matter", `---\nalwaysApply: true\n\n${block}`],
  ["has a blank line before its front matter", `\n---\nalwaysApply: true\n---\n\n${block}`],
]) {
  test(`a Cursor rule that ${name} fails, because Cursor would not apply it to every request`, () => {
    const r = check({ [MDC]: body });
    assert.equal(r.status, 1);
    assert.match(r.stdout + r.stderr, /alwaysApply/);
  });
}

test("a Cursor rule with a comment after alwaysApply: true passes", () => {
  const r = check({ [MDC]: valid[MDC].replace("alwaysApply: true", "alwaysApply: true # every request") });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("AGENTS.md points back to CLAUDE.md for the full rules", () => {
  // AGENTS.md is the file most non-Claude agents read; it must point back to the full rules.
  const agents = readFileSync(resolve(here, "..", "AGENTS.md"), "utf8");
  assert.match(agents, /CLAUDE\.md/);
  assert.ok(agents.includes(RULE));
});
