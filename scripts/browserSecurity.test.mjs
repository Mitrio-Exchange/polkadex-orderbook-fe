import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync, brotliCompressSync } from "node:zlib";
import { randomUUID } from "node:crypto";
import { checkBrowserOutput } from "./browserSecurity.mjs";

function site(t) {
  const dir = mkdtempSync(join(tmpdir(), "orderbook-output-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "index.html"), "<html></html>");
  return dir;
}

test("checks a complete public site without flagging library format labels", t => {
  const dir = site(t);
  writeFileSync(join(dir, "assets", "wallet.js"), "const label = 'BEGIN PRIVATE KEY';");
  assert.equal(checkBrowserOutput(dir, {}), 2);
});

for (const [file, encode] of [
  ["late.js", value => Buffer.from(value)],
  ["font.woff2", value => Buffer.concat([Buffer.from([0, 255]), Buffer.from(value)])],
  ["late.js.gz", gzipSync],
  ["late.js.br", brotliCompressSync],
]) {
  test("rejects a server-only value in " + file + " without echoing it", t => {
    const dir = site(t);
    const marker = randomUUID();
    writeFileSync(join(dir, "assets", file), encode(marker));
    assert.throws(() => checkBrowserOutput(dir, { NEXT_PUBLIC_FAUCET_API_KEY: marker }),
      error => /credential/i.test(error.message) && !error.message.includes(marker));
  });
}

test("detects credential material without access to the build environment", t => {
  const dir = site(t);
  const marker = ["-----BEGIN ", "PRIVATE KEY-----\n", Buffer.alloc(90, 7).toString("base64"), "\n-----END ", "PRIVATE KEY-----"].join("");
  writeFileSync(join(dir, "assets", "config.txt"), marker);
  assert.throws(() => checkBrowserOutput(dir, {}), /credential/i);
});

for (const name of [".env.production", "app.js.map", "server.pem"]) {
  test("refuses nonpublic release file " + name, t => {
    const dir = site(t);
    writeFileSync(join(dir, name), "fixture");
    assert.throws(() => checkBrowserOutput(dir, {}), /file/i);
  });
}

test("requires a real release root and refuses links before following them", t => {
  const dir = site(t);
  const link = join(dir, "assets", "other.html");
  symlinkSync(join(dir, "index.html"), link);
  assert.throws(() => checkBrowserOutput(dir, {}), /link|file/i);
  rmSync(link);
  rmSync(join(dir, "index.html"));
  assert.throws(() => checkBrowserOutput(dir, {}), /index.html/);
});

test("rejects embedded provider credentials even without their build variables", t => {
  const dir = site(t);
  const bytes = join(dir, "assets", "provider.bin");
  for (const prefix of ["sntry" + "s_", "sntry" + "u_", "gh" + "p_", "npm" + "_"]) {
    const marker = prefix + randomUUID().replaceAll("-", "") + "abcd";
    writeFileSync(bytes, Buffer.concat([Buffer.from([0]), Buffer.from(marker)]));
    assert.throws(() => checkBrowserOutput(dir), error => /credential/i.test(error.message) && !error.message.includes(marker));
  }
});

test("checks every emitted HTML entry and scans assets outside its directory", t => {
  const dir = site(t);
  rmSync(join(dir, "index.html"));
  writeFileSync(join(dir, "assets", "entry.html"), "<html></html>");
  const entries = ["assets/entry.html"];
  assert.equal(checkBrowserOutput(dir, {}, entries), 1);
  assert.throws(() => checkBrowserOutput(dir, {}, []), /HTML entry/i);
  assert.throws(() => checkBrowserOutput(dir, {}, [...entries, "missing.html"]), /missing.html/);
  const marker = randomUUID();
  writeFileSync(join(dir, "elsewhere.bin"), marker);
  assert.throws(() => checkBrowserOutput(dir, { GATEWAY_SECRET: marker }, entries), /credential/i);
});
