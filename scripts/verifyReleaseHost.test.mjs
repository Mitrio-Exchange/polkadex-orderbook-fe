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
