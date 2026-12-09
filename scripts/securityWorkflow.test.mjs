import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import yaml from "js-yaml";

const workflow = name => yaml.load(readFileSync(new URL("../.github/workflows/" + name + ".yml", import.meta.url), "utf8"));

test("every pull request compares both lockfiles against its base", () => {
  const audit = workflow("dependency-audit");
  assert.ok(Object.hasOwn(audit.on, "pull_request"));
  assert.equal(audit.on.pull_request?.paths, undefined);
  assert.ok(audit.on.schedule.length > 0);
  const scan = audit.jobs.scan.steps.find(step => step.env?.BASE_SHA);
  assert.match(scan.env.BASE_SHA, /github.event.pull_request.base.sha/);
  assert.match(scan.run, /--offline/);
  assert.match(scan.run, /-L .*yarn.lock.*-L .*e2e\/package-lock.json/);
  assert.match(scan.run, /dependencyAudit.mjs/);
});

test("a tagged candidate requires the strict audit before qualification", () => {
  const { jobs } = workflow("release");
  assert.equal(jobs.audit.uses, "./.github/workflows/dependency-audit.yml");
  assert.match(jobs.audit.if, /github.event_name == 'push'/);
  assert.deepEqual(new Set(jobs.qualify.needs), new Set(["audit", "build"]));
  assert.match(jobs.qualify.if, /needs.audit.result == 'success'/);
  assert.match(jobs.qualify.if, /github.event_name == 'pull_request' && needs.audit.result == 'skipped'/);
});
