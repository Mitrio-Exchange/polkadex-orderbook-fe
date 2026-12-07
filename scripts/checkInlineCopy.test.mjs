// Exercise the CI command against isolated screens so any reported line is a real finding.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function fixture(t, files) {
  const root = mkdtempSync(join(tmpdir(), "screen-copy-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const folder of ["scripts", "src/pages", "src/components", "src/features"]) {
    mkdirSync(join(root, folder), { recursive: true });
  }
  copyFileSync(new URL("./check-inline-copy.sh", import.meta.url), join(root, "scripts/check-inline-copy.sh"));
  for (const [path, body] of Object.entries(files)) writeFileSync(join(root, path), body);
  return (args = [], mode = "") => spawnSync("bash", ["scripts/check-inline-copy.sh", ...args], {
    cwd: root, encoding: "utf8", env: { ...process.env, INLINE_COPY_MODE: mode },
  });
}

for (const [folder, source] of [
  ["pages", 'export const View = () => <p>Check your wallet</p>;'],
  ["components", 'export const View = () => <Panel aria-label="Check your wallet" />;'],
  ["features", 'export function show() { toast.info("Check your wallet"); }'],
]) {
  test(`a single inline sentence in ${folder} fails without flags and lists its location`, t => {
    const path = `src/${folder}/View.tsx`;
    const check = fixture(t, { [path]: source });
    const result = check(["--list"]);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.ok(result.stdout.includes(`${path}:1:`));
  });
}

test("the CI fail flag enforces zero even in an inherited warning environment", t => {
  const check = fixture(t, { "src/pages/Bad.tsx": '<Panel title="Check your wallet" />' });
  assert.equal(check(["--fail"], "warn").status, 1);
});

test("deck expressions, comments and test examples pass the default check", t => {
  const check = fixture(t, {
    "src/pages/View.tsx": '/* This comment has words. */\nexport const View = () => <Panel title={COPY.title}>{COPY.body}</Panel>;',
    "src/pages/View.test.tsx": 'export const Example = () => <p>Check your wallet</p>;',
  });
  assert.equal(check().status, 0);
  assert.equal(check([], "invalid").status, 2);
});

test("legacy warning options cannot make a finding pass", t => {
  const check = fixture(t, { "src/pages/Bad.tsx": '<Panel title="Check your wallet" />' });
  assert.equal(check(["--warn"]).status, 1);
  assert.equal(check([], "warn").status, 1);
});

test("an empty scan cannot certify a clean app", t => {
  const result = fixture(t, {})();
  assert.notEqual(result.status, 0);
  assert.match(result.stdout + result.stderr, /no screens/i);
});

test("the shipping screens have zero reported inline sentences", () => {
  const root = new URL("../", import.meta.url);
  const result = spawnSync("bash", ["scripts/check-inline-copy.sh", "--fail", "--list"], {
    cwd: root, encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
