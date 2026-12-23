import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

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

test("CI archives the app licence inventory and browser-test lock metadata for review", () => {
  const ci = workflow("ci");
  assert.match(ci, /yarn --offline --json licenses list/);
  assert.match(ci, /cp e2e\/package-lock.json/);
  assert.match(ci, /name: dependency-licences/);
});

const github = new URL("../.github/", import.meta.url);
const workflows = readdirSync(new URL("workflows/", github)).filter(name => /\.ya?ml$/.test(name)).map(name => "workflows/" + name);
const actions = readdirSync(new URL("actions/", github)).map(name => `actions/${name}/action.yml`);

test("every third-party action is pinned to a commit, with its version beside it", () => {
  let pinned = 0;
  for (const name of [...workflows, ...actions]) {
    for (const [, target, note] of readFileSync(new URL(name, github), "utf8").matchAll(/^\s*(?:- )?uses:\s*(\S+)(.*)$/gm)) {
      if (target.startsWith("./")) continue;
      assert.match(target, /^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/, `${name}: ${target}`);
      assert.match(note, /^ # v\d+\.\d+\.\d+$/, `${name}: ${target}`);
      pinned++;
    }
  }
  assert.ok(pinned > 10);
});

test("no workflow gets more than read access", () => {
  for (const name of workflows) {
    const source = readFileSync(new URL(name, github), "utf8");
    assert.match(source, /^permissions:\n  contents: read\n(?! )/m, name);
    assert.doesNotMatch(source, /:\s*write\b|write-all/, name);
  }
});
