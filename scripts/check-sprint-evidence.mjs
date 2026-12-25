// Check a MONEY pull request's own record of its red commits against its real commit graph. The
// rows are in the description. check-pr-body.sh passes it in PR_BODY, without its comments:
//   - TDD-red: <red commit> | <test path> | <source path>
// Review verifies the observed failure, its relation to the acceptance criterion, and the mutation.
import { execFileSync, spawnSync } from "node:child_process";

const git = (...args) => execFileSync("git", ["--literal-pathspecs", ...args], {
  encoding: "utf8", maxBuffer: 16 * 1024 * 1024,
});
const ancestor = (a, b) => spawnSync("git", ["merge-base", "--is-ancestor", a, b]).status === 0;
const testFile = (path) => /\.(test|spec)\.[cm]?[jt]sx?$|^deploy\/tests\/test[^/]*\.py$/.test(path);
function addedTestLine(line, path) {
  if (!line.startsWith("+") || line.startsWith("+++")) return false;
  const text = line.slice(1).trim();
  if (path.endsWith(".py") && /^(?:#|"""|''')/.test(text)) return false;
  return text !== "" && !/^(?:\/\/|\/\*|\*|import\s+type\b)/.test(text);
}
const docsFile = (path) => /\.md$/i.test(path) || path === ".cursor/rules/tdd.mdc";
// What the server runs and how it is set up. A workflow is left to the Fable reviewer (docs/HANDOVER.md section 7).
const deployFile = (path) => path.startsWith("deploy/") && !path.startsWith("deploy/tests/") && !docsFile(path);
const implementation = (path) => deployFile(path) || (/^(src|scripts)\//.test(path) && /\.(?:[cm]?[jt]sx?|css|sh)$/.test(path) &&
  !testFile(path) && !/\.d\.ts$|^src\/test\/|\/fixtures\//.test(path));

function check(base, head, docsOnly) {
  const tip = git("rev-parse", "--verify", `${head}^{commit}`).trim();
  const fork = git("merge-base", base, tip).trim();
  const fields = git("diff", "--name-status", "-z", "--find-renames=100%", fork, tip).split("\0");
  const missing = new Set();
  for (let i = 0; i < fields.length - 1;) {
    const status = fields[i++];
    const oldPath = fields[i++];
    const path = status === "R100" ? fields[i++] : oldPath;
    if (docsOnly && (!docsFile(oldPath) || !docsFile(path))) {
      throw new Error(`docs-only declaration conflicts with ${path}`);
    }
    // The server finds a deploy file by its name, so a move there is a change.
    const moved = status === "R100" && implementation(oldPath) && !deployFile(path);
    if (implementation(path) && !moved) missing.add(path);
    if (deployFile(oldPath)) missing.add(oldPath);
  }

  if (missing.size === 0) return;

  const lines = (process.env.PR_BODY ?? "").split("\n");
  for (const line of lines.filter((text) => text.startsWith("- TDD-red: "))) {
    const match = /^- TDD-red: ([0-9a-f]{7,40}) \| (.+?) \| (.+)$/.exec(line);
    if (!match) throw new Error(`invalid evidence row: ${line}`);
    const [, sha, test, source] = match;
    const red = git("rev-parse", "--verify", `${sha}^{commit}`).trim();
    const parents = git("show", "-s", "--format=%P", red).trim().split(" ");
    if (red === fork || red === tip || !ancestor(fork, red) || !ancestor(red, tip) || parents.length !== 1) {
      throw new Error(`${sha} must be a pre-fix commit on this branch`);
    }
    const before = parents[0];
    const addedTest = git("diff", "--unified=0", before, red, "--", test).split("\n")
      .some((line) => addedTestLine(line, test));
    if (!testFile(test) || !addedTest || !git("ls-tree", "--name-only", tip, "--", test).trim()) {
      throw new Error(`${sha} must add test lines to ${test} and keep the test in the PR`);
    }
    if (git("diff", "--name-only", before, red, "--", source) ||
        !git("diff", "--name-only", red, tip, "--", source)) {
      throw new Error(`${source} must change after its red checkpoint ${sha}`);
    }
    missing.delete(source);
  }
  if (missing.size) throw new Error(`the description has no TDD-red row for: ${[...missing].join(", ")}`);
}

try {
  const [base, head, marker] = process.argv.slice(2);
  check(base, head, marker === "docs-only");
  console.log("check-sprint-evidence: OK");
} catch (error) {
  console.error(`check-sprint-evidence: FAIL - ${error.message}`);
  process.exitCode = 1;
}
