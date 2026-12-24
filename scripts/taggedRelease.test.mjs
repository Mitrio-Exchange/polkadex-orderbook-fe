import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { ipfsPolicy } from "./ipfsPolicy.mjs";

const program = resolve("scripts/tagged-release.mjs");
const artifact = pathToFileURL(resolve("scripts/ipfsArtifact.mjs")).href;
const profile = { NETWORK: "testnet", VENUE_GATEWAY_URL: "https://gateway.operator.exchange",
  VENUE_RPC_URL: "wss://rpc.operator.exchange", VENUE_GENESIS_HASH: "0x" + "44".repeat(32), VENUE_ID: "3",
  VENUE_PALLET: "Settlement" };
function checkout(t, options = {}) {
  const temp = mkdtempSync(join(tmpdir(), "orderbook-tag-"));
  t.after(() => rmSync(temp, { recursive:true, force:true }));
  const root = join(temp, "repo"), out = join(temp, "candidate");
  mkdirSync(join(root, "scripts"), {recursive:true}); mkdirSync(join(root, "deploy"));
  const write = (name, body) => writeFileSync(join(root, name), body);
  write(".gitignore", "dist-ipfs/\n.env*\n");
  write("package.json", JSON.stringify({version:options.version ?? "0.2.0"}));
  write("CHANGELOG.md", options.notes ?? "## 0.2.0\n\n- Network profiles.\n");
  write("deploy/release-profile.json", JSON.stringify({...profile,...options.profile}));
  // Keep the packager's Git, Kubo, source stamp and CAR operations real. A small
  // fixture site makes it cheap to exercise failures and inspect the builder env.
  write("scripts/build-ipfs.mjs", `
    import {stampArtifact} from ${JSON.stringify(artifact)};
    import {mkdirSync,writeFileSync} from "node:fs";
    import {execFileSync} from "node:child_process";
    mkdirSync("dist-ipfs", {recursive:true});
    const put = (name, data) => writeFileSync("dist-ipfs/"+name,data);
    put("app.js", JSON.stringify([process.env.VENUE_ID,process.env.VITE_UNREVIEWED,process.env.GATEWAY_SECRET,process.env.RELEASE_STAGE]));
    put("icon.svg","icon"); put("site.webmanifest", JSON.stringify({scope:"./", start_url:"./#/markets",icons:[{src:"./icon.svg"}]}));
    put("index.html", ${JSON.stringify('<html><head><meta http-equiv="Content-Security-Policy" content="'+ipfsPolicy+'"></head><body><script type="module" src="./app.js"></script></body></html>')});
    stampArtifact("dist-ipfs",{commit:execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(), dirty:false});
  `);
  const git = (...args) => execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();
  git("init","-q"); git("add","."); git("-c","user.name=Fixture","-c","user.email=fixture@example.invalid","commit","-qm","fixture"); git("tag","v0.2.0");
  const run = (...args) => spawnSync(process.execPath,[program,...args],{cwd:root,encoding:"utf8",
    env:{...process.env,VITE_UNREVIEWED:"ambient",VENUE_ID:"99",GATEWAY_SECRET:"private-fixture"}});
  return {root,temp,out,write,git,run,pack:()=>run("pack","v0.2.0",out)};
}
test("two packages for one tag agree on the bytes, clean commit, CID and public profile", t => {
  const f = checkout(t), second = join(f.temp,"second");
  for (const path of [f.out,second]) { const built = f.run("pack","v0.2.0",path); assert.equal(built.status,0,built.stderr); }
  const record = JSON.parse(readFileSync(join(f.out,"release.json")));
  assert.equal(record.commit,f.git("rev-parse","HEAD")); assert.equal(record.tag,"v0.2.0"); assert.equal(record.version,"0.2.0");
  assert.equal(record.network,"testnet"); assert.equal(record.genesisHash,profile.VENUE_GENESIS_HASH);
  assert.equal(record.profileSha256,createHash("sha256").update(readFileSync(join(f.root,"deploy/release-profile.json"))).digest("hex"));
  assert.match(record.cid,/^bafy[a-z2-7]+$/);
  assert.equal(readFileSync(join(f.out,"site/app.js"),"utf8"),'["3",null,null,""]');
  const compare = () => f.run("compare",f.out,second);
  const equal = compare(); assert.equal(equal.status,0,equal.stderr);
  const meta = join(second,"release.json");
  writeFileSync(meta,JSON.stringify({...record,network:"mainnet"}));
  assert.notEqual(compare().status,0);
  writeFileSync(meta,JSON.stringify(record));
  const car = join(second,"site.car"), bytes = readFileSync(car);
  writeFileSync(car,"broken"); assert.notEqual(compare().status,0); writeFileSync(car,bytes);
  writeFileSync(join(second,"site/app.js"),"changed"); assert.notEqual(compare().status,0);
});
test("a beta tag of the same version builds as a beta, and says so in its record", t => {
  const f = checkout(t);
  f.git("tag","v0.2.0-beta.1");
  const built = f.run("pack","v0.2.0-beta.1",f.out); assert.equal(built.status,0,built.stderr);
  const record = JSON.parse(readFileSync(join(f.out,"release.json")));
  assert.equal(record.tag,"v0.2.0-beta.1"); assert.equal(record.version,"0.2.0"); assert.equal(record.rehearsal,false);
  assert.equal(readFileSync(join(f.out,"site/app.js"),"utf8"),'["3",null,null,"beta"]');
});
for (const tag of ["v0.2.0-beta","v0.2.0-beta.0","v0.2.0-Beta.1","v0.2.0-rc.1","v0.2.1-beta.1"]) test("tag packaging refuses "+tag,t=>{
  const f = checkout(t); f.git("tag",tag); const result = f.run("pack",tag,f.out);
  assert.notEqual(result.status,0); assert.match(result.stderr,/Tag must match the package version/);
});
for (const [name,options,alter,reason] of [
  ["version",{version:"0.2.1"},()=>{},/version/i],
  ["changelog",{notes:"## 0.1.0\n\n- Older.\n"},()=>{},/changelog/i],
  ["uncommitted source",{},f=>f.write("CHANGELOG.md","changed"),/clean|dirty/i],
  ["server secret in telemetry URL",{profile:{SENTRY_DSN:"https://public:secret@monitor.operator.exchange/9"}},()=>{},/SENTRY_DSN/],
  ["credential in RPC query",{profile:{VENUE_RPC_URL:"wss://rpc.operator.exchange/path?apikey=fixture"}},()=>{},/VENUE_RPC_URL/],
  ["server proxy in static profile",{profile:{SERVER_BASE_URL:"https://charts.operator.exchange"}},()=>{},/SERVER_BASE_URL/],
  ["faucet proxy in static profile",{profile:{FAUCET_URL:"https://faucet.operator.exchange"}},()=>{},/FAUCET_URL/],
  ["enabled faucet in static profile",{profile:{ENABLE_FAUCET:"true"}},()=>{},/ENABLE_FAUCET/],
  ["wrong tag target",{},f=>f.git("-c","user.name=Fixture","-c","user.email=fixture@example.invalid","commit","--allow-empty","-qm","next"),/tag does not point/i],
  ["ignored Vite overrides",{},f=>f.write(".env.ipfs.local","VITE_BAD=bad"),/\.env/i],
  ["release stage in the profile",{profile:{RELEASE_STAGE:"beta"}},()=>{},/RELEASE_STAGE/],
  ["private profile key",{profile:{GATEWAY_SECRET:"fixture"}},()=>{},/GATEWAY_SECRET/],
  ["template settings",{profile:{VENUE_RPC_URL:"wss://chain.example.invalid"}},()=>{},/placeholder|fixture|invalid host/i],
]) test("tag packaging refuses "+name,t=>{
  const f=checkout(t,options); alter(f); const result=f.pack();
  assert.notEqual(result.status,0); assert.match(result.stderr,reason);
});

test("the IPFS release uses deterministic CommonJS initialization across independent builds", async t => {
  const {loadConfigFromFile} = await import("vite");
  const root = process.cwd();
  const temp = mkdtempSync(join(tmpdir(), "release-config-"));
  t.after(() => rmSync(temp,{recursive:true,force:true}));
  writeFileSync(join(temp,".env.ipfs"),readFileSync(join(root,".env.ipfs.example")));
  process.chdir(temp);
  try {
    const {config} = await loadConfigFromFile({command:"build",mode:"ipfs"},join(root,"vite.config.ts"),temp,"silent");
    assert.equal(config.build.commonjsOptions?.strictRequires,true);
  } finally { process.chdir(root); }
});

test("IPFS resolves the emitter to the same entry for mixed consumers and preserves nested versions", async t => {
  const {resolveConfig} = await import("vite");
  const {createRequire} = await import("node:module");
  const require = createRequire(import.meta.url);
  const root = process.cwd();
  const temp = mkdtempSync(join(tmpdir(), "release-resolver-"));
  t.after(() => rmSync(temp,{recursive:true,force:true}));
  writeFileSync(join(temp,".env.ipfs"),readFileSync(join(root,".env.ipfs.example")));
  process.chdir(temp);
  try {
    const config = await resolveConfig({root, configFile:join(root,"vite.config.ts"),mode:"ipfs",logLevel:"silent"}, "build");
    const resolveEntry = config.createResolver();
    const entries = [];
    for (const importer of [require.resolve("@polkadot/api"), require.resolve("tronweb")]) {
      const expected = createRequire(importer).resolve("eventemitter3");
      entries.push(expected);
      assert.equal(await resolveEntry("eventemitter3", importer), expected);
    }
    assert.notEqual(entries[0], entries[1]);
  } finally { process.chdir(root); }
});

test("packages the reviewed operations endpoints and maintenance mode", t => {
  const f = checkout(t,{profile:{STATUS_FEED_URL:"https://status.operator.exchange/status.json",
    VENUE_FALLBACK_RPC_URL:"wss://secondary.operator.exchange",MAINTENACE_MODE:"true"}});
  const result = f.pack();
  assert.equal(result.status,0,result.stderr);
});
test("requires a public reporting DSN on a mainnet release tag", t => {
  const result = checkout(t,{profile:{NETWORK:"mainnet"}}).pack();
  assert.notEqual(result.status,0);
  assert.match(result.stderr,/SENTRY_DSN/);
});
