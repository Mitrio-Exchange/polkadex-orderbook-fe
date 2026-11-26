// check-agent-docs: every AI agent's instruction file states the test-first rule.
//
// WHY THIS EXISTS
// Each coding agent reads its own file and no other: Claude Code reads CLAUDE.md, Codex, Cursor's
// agent, Jules and most others read AGENTS.md, GitHub Copilot reads .github/copilot-instructions.md,
// Cursor reads .cursor/rules. A rule written in one of them is invisible to the agents that read
// another, and the TDD rule (docs/HANDOVER.md section 7) sat on line 105 of CLAUDE.md, below the
// point where an agent has already planned its work. CI's check-tdd and check-pr-body catch some
// of what an agent skips; this keeps the instruction itself where every agent looks first.
//
// The rule is one exact sentence, so a reword in one file shows up here instead of drifting.
import { existsSync, readFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const RULE = "No production code without a test that failed first.";
const FILES = ["CLAUDE.md", "AGENTS.md", ".github/copilot-instructions.md", ".cursor/rules/tdd.mdc"];
const CLAUDE_HEAD = 40;

const root = process.env.AGENT_DOCS_ROOT || resolve(dirname(fileURLToPath(import.meta.url)), "..");
const problems = [];

for (const path of FILES) {
  const file = join(root, path);
  if (!existsSync(file)) { problems.push(`${path}: missing`); continue; }
  const text = readFileSync(file, "utf8");
  if (!text.includes(RULE)) { problems.push(`${path}: does not say "${RULE}" (the rule a test failed first)`); continue; }
  for (const section of ["Red run", "Mutation probes"]) {
    if (!text.includes(section)) problems.push(`${path}: does not name the pull request's "${section}" section`);
  }
  if (path === "CLAUDE.md" && !text.split("\n").slice(0, CLAUDE_HEAD).join("\n").includes(RULE)) {
    problems.push(`CLAUDE.md: the rule must be in its first ${CLAUDE_HEAD} lines, where an agent reads before it plans`);
  }
  if (path.endsWith(".mdc") && !/^---\n[\s\S]*?^alwaysApply:\s*true\s*$[\s\S]*?^---/m.test(text)) {
    problems.push(`${path}: needs "alwaysApply: true" in its front matter, or Cursor applies it only when asked`);
  }
}

if (problems.length) {
  console.log("check-agent-docs: FAIL - an agent's instruction file is missing the test-first rule");
  for (const p of problems) console.log(`  ${p}`);
  process.exit(1);
}
console.log(`check-agent-docs: OK - ${FILES.length} agent instruction files state the test-first rule`);
