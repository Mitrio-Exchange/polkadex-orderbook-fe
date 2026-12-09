import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const workflow = name => readFileSync(new URL("../.github/workflows/" + name + ".yml", import.meta.url), "utf8");

test("every pull request compares both lockfiles against its base", () => {
  const audit = workflow("dependency-audit");
  assert.match(audit, /^  pull_request:\s*\n  \S/m);
  assert.match(audit, /^  schedule:/m);
  assert.match(audit, /BASE_SHA:.*github.event.pull_request.base.sha/);
  assert.match(audit, /--offline/);
  assert.match(audit, /-L .*yarn.lock.*-L .*e2e\/package-lock.json/);
  assert.match(audit, /dependencyAudit.mjs/);
});

test("a tagged candidate requires the strict audit before qualification", () => {
  const release = workflow("release");
  assert.match(release, /  audit:\n    if: github.event_name == 'push'\n    uses: \.\/\.github\/workflows\/dependency-audit.yml/);
  assert.match(release, /  qualify:\n    needs: \[build, audit\]/);
  assert.match(release, /needs.audit.result == 'success'/);
  assert.match(release, /github.event_name == 'pull_request' && needs.audit.result == 'skipped'/);
});
