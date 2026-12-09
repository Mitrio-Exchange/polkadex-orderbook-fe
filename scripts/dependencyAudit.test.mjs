import { test } from "node:test";
import assert from "node:assert/strict";
import { auditFindings, pendingFindings } from "./dependencyAudit.mjs";

function source(path, version, ids = []) {
  return {
    source: { type: "lockfile", path },
    packages: [{
      package: { ecosystem: "npm", name: "example", version },
      vulnerabilities: ids.map(id => ({ id, database_specific: { severity: "HIGH" } })),
    }],
  };
}

function report(id = "GHSA-test", version = "1.0.0") {
  return { results: [
    source("/a/yarn.lock", version, [id]),
    source("/a/e2e/package-lock.json", "1.1.0"),
  ] };
}

test("extracts package, version, lockfile and advisory without retaining private paths or advisory text", () => {
  assert.deepEqual(auditFindings(report(), "/a"), [
    { lockfile: "yarn.lock", name: "example", version: "1.0.0", id: "GHSA-test", severity: "HIGH" },
  ]);
});

test("PRs compare the same advisory snapshot against the base and tags require zero open findings", () => {
  const head = auditFindings(report("GHSA-new"), "/a");
  const base = auditFindings(report(), "/a");
  assert.deepEqual(pendingFindings(head, base), head);
  assert.deepEqual(pendingFindings(head, head), []);
  assert.deepEqual(pendingFindings(head), head);

  const differentVersion = auditFindings(report("GHSA-new", "2.0.0"), "/a");
  assert.deepEqual(pendingFindings(differentVersion, head), differentVersion);
  const moved = [{ ...head[0], lockfile: "e2e/package-lock.json" }];
  assert.deepEqual(pendingFindings(moved, head), moved);
});

test("refuses missing, duplicate, empty or unrecognized input instead of recording a clean scan", () => {
  const [root, e2e] = report().results;
  for (const results of [
    [], [root], [root, root], [root, { ...e2e, packages: [] }],
    [root, source("/else/e2e/package-lock.json", "1")],
    [root, { ...e2e, packages: [{}] }], [source("/a/yarn.lock", "1", [undefined]), e2e],
  ]) {
    assert.throws(() => auditFindings({ results }, "/a"));
  }
});
