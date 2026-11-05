import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stampArtifact, verifyArtifact } from "./ipfsArtifact.mjs";

const fixture = (t) => {
  const dir = mkdtempSync(join(tmpdir(), "orderbook-ipfs-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "assets/app.js"), "export const app = true;");
  writeFileSync(join(dir, "favicon.svg"), "<svg/>");
  writeFileSync(join(dir, "index.html"), '<html><head><link rel="manifest" href="./site.webmanifest"></head><body><script type="module" src="./assets/app.js"></script></body></html>');
  writeFileSync(join(dir, "site.webmanifest"), JSON.stringify({ start_url: "./#/markets", scope: "./", icons: [{ src: "./favicon.svg" }] }));
  return dir;
};
const source = { commit: "a".repeat(40), dirty: false };

test("stamps the actual file bytes and verifies an unchanged release", (t) => {
  const dir = fixture(t);
  const manifest = stampArtifact(dir, source);
  assert.deepEqual(manifest.source, source);
  assert.match(manifest.files["assets/app.js"], /^[a-f0-9]{64}$/);
  assert.deepEqual(verifyArtifact(dir), manifest);
  assert.equal(manifest.files["ipfs-release.json"], undefined);
});
test("changed and extra files fail verification", (t) => {
  for (const file of ["assets/app.js", "extra.js"]) {
    const dir = fixture(t);
    stampArtifact(dir, source);
    writeFileSync(join(dir, file), "modified");
    assert.throws(() => verifyArtifact(dir), /files|digest/);
  }
});
test("rejects a missing module rather than packaging a broken page", (t) => {
  const dir = fixture(t);
  rmSync(join(dir, "assets/app.js"));
  assert.throws(() => stampArtifact(dir, source), /missing/);
});
test("rejects root, external and escaping asset links", (t) => {
  for (const url of ["/assets/app.js", "https://cdn.example/app.js", "../app.js"]) {
    const dir = fixture(t);
    writeFileSync(join(dir, "index.html"), `<script type="module" src="${url}"></script>`);
    assert.throws(() => stampArtifact(dir, source), /relative/);
  }
});
test("rejects a manifest that sends the app to the gateway root", (t) => {
  const dir = fixture(t);
  const manifest = JSON.parse(readFileSync(join(dir, "site.webmanifest"), "utf8"));
  manifest.start_url = "/markets";
  writeFileSync(join(dir, "site.webmanifest"), JSON.stringify(manifest));
  assert.throws(() => stampArtifact(dir, source), /manifest/);
});
test("refuses private files and symlinks in a release directory", (t) => {
  for (const file of [".env", "debug.map"]) {
    const dir = fixture(t);
    writeFileSync(join(dir, file), "not for publication");
    assert.throws(() => stampArtifact(dir, source), /not permitted/);
  }
  const dir = fixture(t);
  symlinkSync(join(dir, "assets/app.js"), join(dir, "link.js"));
  assert.throws(() => stampArtifact(dir, source), /symlink/);
});
