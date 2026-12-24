// check-agent-docs: every AI agent's instruction file states the three levels of testing and review.
//
// WHY THIS EXISTS
// Each coding agent looks in its own place: Claude Code reads CLAUDE.md; Codex, Jules, Cursor's
// agent and Copilot's coding agent read AGENTS.md; Copilot reads .github/copilot-instructions.md;
// Cursor applies .cursor/rules; Gemini CLI reads GEMINI.md. A rule written in only some of them is
// invisible to the agents that read the others, and the TDD rule (docs/HANDOVER.md section 7) sat on line 105 of CLAUDE.md, below the
// point where an agent has already planned its work. CI's check-tdd and check-pr-body catch some
// of what an agent skips; this keeps the instruction itself where every agent looks first.
//
// The rule block (from "Testing and review match risk." to "section 7.") must be the same text in every file as
// in CLAUDE.md, so a reword in one copy fails here instead of drifting.
import { existsSync, readFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const START = "Testing and review match risk.";
const RULE = "No production code without a test that failed first.";
const FILES = ["CLAUDE.md", "AGENTS.md", "GEMINI.md", ".github/copilot-instructions.md", ".cursor/rules/tdd.mdc"];
const END = "section 7.";
const CLAUDE_HEAD = 40;

const root = process.env.AGENT_DOCS_ROOT || resolve(dirname(fileURLToPath(import.meta.url)), "..");
const problems = [];

// Line ends and a byte order mark are an editor's choice, not a difference in the words.
const read = (file) => readFileSync(file, "utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
const ruleBlock = (text) => {
  const start = text.indexOf(START);
  const end = text.indexOf(END, start);
  return start < 0 || end < 0 ? null : text.slice(start, end + END.length);
};
// Cursor reads front matter only at the very top of the file, closed by a second "---" line.
const alwaysApplied = (text) => {
  const m = /^---\n([\s\S]*?)\n---(\n|$)/.exec(text);
  return !!m && /^alwaysApply:\s*true\s*(#.*)?$/m.test(m[1]);
};

let reference = null;
for (const path of FILES) {
  const file = join(root, path);
  if (!existsSync(file)) { problems.push(`${path}: missing`); continue; }
  const text = read(file);
  if (!text.includes(RULE)) { problems.push(`${path}: does not say "${RULE}" (the rule a test failed first)`); continue; }
  if (!text.includes(START)) { problems.push(`${path}: does not say "${START}" (the three levels)`); continue; }
  for (const section of ["Red run", "Mutation probes"]) {
    if (!text.includes(section)) problems.push(`${path}: does not name the pull request's "${section}" section`);
  }
  const blockText = ruleBlock(text);
  if (path === "CLAUDE.md") {
    reference = blockText;
    if (!text.split("\n").slice(0, CLAUDE_HEAD).join("\n").includes(RULE)) {
      problems.push(`CLAUDE.md: the rule must be in its first ${CLAUDE_HEAD} lines, where an agent reads before it plans`);
    }
  } else if (reference !== null && blockText !== reference) {
    problems.push(`${path}: the rule block (from "${START}" to "${END}") differs from CLAUDE.md's; copy it from there`);
  }
  if (path.endsWith(".mdc") && !alwaysApplied(text)) {
    problems.push(`${path}: needs "alwaysApply: true" in front matter at the top of the file, or Cursor applies it only when asked`);
  }
}

if (problems.length) {
  console.log("check-agent-docs: FAIL - an agent's instruction file is missing the test-first rule");
  for (const p of problems) console.log(`  ${p}`);
  process.exit(1);
}
console.log(`check-agent-docs: OK - ${FILES.length} agent instruction files state the test-first rule`);
