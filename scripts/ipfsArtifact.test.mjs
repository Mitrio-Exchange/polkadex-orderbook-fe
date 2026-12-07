import { createHash } from "node:crypto";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stampArtifact, verifyArtifact } from "./ipfsArtifact.mjs";

const policy = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: https:; connect-src 'self' https: wss:; worker-src 'self' blob:; frame-src https:; base-uri 'self'; form-action 'self'; object-src 'none'";
const meta = `<meta http-equiv="Content-Security-Policy" content="${policy}">`;
const fixture = (t) => {
  const dir = mkdtempSync(join(tmpdir(), "orderbook-ipfs-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "assets/app.js"), "export const app = true;");
  writeFileSync(join(dir, "favicon.svg"), "<svg/>");
  writeFileSync(join(dir, "index.html"), `<html><head>${meta}<link rel="manifest" href="./site.webmanifest"></head><body><script type="module" src="./assets/app.js"></script></body></html>`);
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
    writeFileSync(join(dir, "index.html"), `<head>${meta}</head><script type="module" src="${url}"></script>`);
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

for (const [reason, change] of [
  ["missing", html => html.replace(meta, "")],
  ["report only", html => html.replace("Content-Security-Policy", "Content-Security-Policy-Report-Only")],
  ["external scripts", html => html.replace("script-src 'self'", "script-src https:")],
  ["external fonts", html => html.replace("font-src 'self'", "font-src *")],
  ["after a resource", html => html.replace(meta, "").replace("</head>", meta + "</head>")],
  ["outside the head", html => html.replace(meta, "").replace("<body>", "<body>" + meta)],
]) {
  test(`rejects an IPFS document with its policy ${reason}, even with a matching digest`, t => {
    const dir = fixture(t);
    const index = join(dir, "index.html");
    const manifest = stampArtifact(dir, source);
    const html = change(readFileSync(index, "utf8"));
    writeFileSync(index, html);
    manifest.files["index.html"] = createHash("sha256").update(html).digest("hex");
    writeFileSync(join(dir, "ipfs-release.json"), JSON.stringify(manifest));
    assert.throws(() => verifyArtifact(dir), /policy/i);
  });
}
