import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {verifyHost} from "./verify-release-host.mjs";

const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const html = Buffer.from("<html></html>");
const js = Buffer.from("export default 1");
const commit = "b".repeat(40);
const stamp = Buffer.from(JSON.stringify({version:1,mode:"ipfs",source:{commit,dirty:false},
  files:{"index.html":hash(html),"assets/app.js":hash(js)}}));
const record = {commit, manifestSha256:hash(stamp)};
const base = "https://release.example.org/app/";
function site(overrides = {}) {
  const files = {"ipfs-release.json":stamp,"index.html":html,"":html,"assets/app.js":js,...overrides};
  return async (url, options) => {
    assert.equal(options.redirect,"error"); assert.equal(options.cache,"no-store");
    const name = new URL(url).pathname.slice("/app/".length);
    return new Response(files[name], {status:files[name] ? 200 : 404});
  };
}
test("checks the directory root, release stamp and every asset under the exact prefix",async()=>{
  await verifyHost(record,base,site());
});
for (const [file,body] of [["",Buffer.from("stale app")],["ipfs-release.json",Buffer.from("{}")],["assets/app.js",html],["index.html",null]]) {
  test("refuses changed or missing served bytes at "+(file||"the root"),async()=>{
    await assert.rejects(verifyHost(record,base,site({[file]:body})));
  });
}
test("requires an isolated origin and secure transport outside loopback",async()=>{
  for(const url of ["http://public.example.org/","https://gateway.example.org/ipfs/bad/","https://gateway.example.org/ipns/name/"])
    await assert.rejects(verifyHost(record,url,site()),/HTTPS|shared|isolated/);
});

test("checks each distinct origin against the same trusted release", async () => {
  const { verifyHosts } = await import("./verify-release-host.mjs");
  const other = "https://second.example.org/app/";
  const seen = new Set();
  const request = (url, options) => {
    seen.add(url.origin);
    return site()(url, options);
  };
  assert.deepEqual(await verifyHosts(record, [base, other], request), [2, 2]);
  assert.equal(seen.size, 2);
  await assert.rejects(verifyHosts(record, [base, other], (url, options) =>
    site(url.hostname === "second.example.org" ? { "assets/app.js": html } : {})(url, options)), /assets\/app.js/);
});

test("rejects a repeated browser origin before downloading any files", async () => {
  const { verifyHosts } = await import("./verify-release-host.mjs");
  let requests = 0;
  await assert.rejects(verifyHosts(record, [base, "https://RELEASE.example.org:443/another/"],
    async () => { requests++; return new Response(); }), /distinct origins/i);
  assert.equal(requests, 0);
});

test("the operator CLI refuses to count two paths on the same host", async () => {
  const { execFile } = await import("node:child_process");
  const { promisify } = await import("node:util");
  const { mkdtemp, writeFile, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dir = await mkdtemp(join(tmpdir(), "q4-release-"));
  try {
    const file = join(dir, "release.json");
    await writeFile(file, JSON.stringify(record));
    await assert.rejects(promisify(execFile)(process.execPath, ["scripts/verify-release-host.mjs", file,
      "http://127.0.0.1:1/", "http://127.0.0.1:1/other/"]), error =>
        error.code === 1 && /distinct origins/i.test(error.stderr));
  } finally { await rm(dir, { recursive: true, force: true }); }
});
