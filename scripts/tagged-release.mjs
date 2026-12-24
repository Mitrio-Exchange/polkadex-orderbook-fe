// Pack a tagged, clean checkout. Only the reviewed public profile reaches Vite.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, cpSync, existsSync, mkdtempSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve, sep } from "node:path";
import { parseEnv, isDeepStrictEqual } from "node:util";
import { verifyArtifact } from "./ipfsArtifact.mjs";

const kubo = "0.39.0";
const importer = ["--cid-version=1", "--hash=sha2-256", "--raw-leaves=true", "--chunker=size-262144",
  "--hidden", "--preserve-mode=false", "--preserve-mtime=false"];
const profileKeys = new Set([
  "NETWORK", "CHAIN_NAME", "CHAIN_SS58", "INDEXER_URL", "VENUE_GATEWAY_URL", "VENUE_GATEWAY_WS_URL",
  "VENUE_RPC_URL", "VENUE_GENESIS_HASH", "VENUE_ID", "VENUE_PALLET", "VENUE_NATIVE_SYMBOL",
  "VENUE_NATIVE_DECIMALS", "VENUE_SPONSORED_REGISTRATION", "LANDING_PAGE", "PROJECT_ID",
  "SENTRY_DSN", "STATUS_FEED_URL", "VENUE_FALLBACK_RPC_URL", "MAINTENACE_MODE", "SERVER_BASE_URL", "FAUCET_URL", "ENABLE_FAUCET",
]);
const sha = path => createHash("sha256").update(readFileSync(path)).digest("hex");
const json = path => JSON.parse(readFileSync(path, "utf8"));
const git = (...args) => execFileSync("git", args, {encoding:"utf8"}).trim();
const cidPattern = /^bafybei[a-z2-7]{52}$/;

function sourceFor(tag) {
  const {version} = json("package.json");
  if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) throw Error("Invalid release version");
  const commit = git("rev-parse","HEAD");
  const rehearsal = tag === `rehearsal-v${version}-${commit.slice(0,12)}`;
  // v1.2.3-beta.1 is a beta of the version in package.json: same notes, lower preset limits.
  const beta = new RegExp(`^v${version.replaceAll(".","\\.")}-beta\\.[1-9]\\d*$`).test(tag);
  if (!rehearsal && !beta && tag !== "v"+version) throw Error("Tag must match the package version");
  if (git("rev-parse","--verify",`refs/tags/${tag}^{commit}`) !== commit) throw Error("Tag does not point to this checkout");
  if (git("status","--porcelain","--untracked-files=all")) throw Error("A release requires a clean checkout");
  for (const file of [".env",".env.local",".env.ipfs",".env.ipfs.local"]) {
    if (existsSync(file)) throw Error(`Unexpected ${file} in the release checkout`);
  }
  const notes = readFileSync("CHANGELOG.md","utf8").split(/^## /m).slice(1);
  if (!notes.some(section => section.startsWith(version+"\n") && section.slice(version.length).trim())) {
    throw Error("CHANGELOG.md needs a dated or pending entry under ## "+version);
  }
  return {tag,version,commit,rehearsal,beta};
}

function publicProfile(rehearsal) {
  const file = rehearsal ? ".env.ipfs.example" : "deploy/release-profile.json";
  if (!existsSync(file)) throw Error("Missing reviewed public build profile: "+file);
  const profile = rehearsal ? {...parseEnv(readFileSync(file,"utf8")), NETWORK:"testnet"} : json(file);
  for (const [name,value] of Object.entries(profile)) {
    if (!profileKeys.has(name) || typeof value !== "string") throw Error("Unsupported public profile setting: "+name);
  }
  if (!["testnet","mainnet"].includes(profile.NETWORK)) throw Error("Select a NETWORK in the release profile");
  if (profile.NETWORK === "mainnet") {
    for (const key of ["SENTRY_DSN","STATUS_FEED_URL","VENUE_FALLBACK_RPC_URL"]) {
      if (!profile[key]) throw Error("The mainnet release profile requires " + key);
    }
  }
  if (profile.MAINTENACE_MODE !== undefined && !["true","false"].includes(profile.MAINTENACE_MODE)) {
    throw Error("MAINTENACE_MODE must be true or false");
  }
  for (const key of ["SERVER_BASE_URL", "FAUCET_URL"]) {
    if (profile[key]) throw Error(key + " needs a server proxy and must be empty for static releases");
  }
  if (profile.ENABLE_FAUCET && profile.ENABLE_FAUCET !== "false") throw Error("Disable ENABLE_FAUCET for static releases");
  for (const key of ["VENUE_GATEWAY_URL","VENUE_RPC_URL","VENUE_GATEWAY_WS_URL","INDEXER_URL","SENTRY_DSN","STATUS_FEED_URL","VENUE_FALLBACK_RPC_URL"]) {
    if (!profile[key]) continue;
    let endpoint;
    try { endpoint = new URL(profile[key]); } catch { throw Error("Invalid URL in "+key); }
    const scheme = ["VENUE_RPC_URL","VENUE_GATEWAY_WS_URL","VENUE_FALLBACK_RPC_URL"].includes(key) ? "wss:" : "https:";
    if (endpoint.protocol !== scheme || endpoint.search || endpoint.hash || endpoint.password ||
        (key !== "SENTRY_DSN" && endpoint.username)) throw Error("Expected a public, credential-free endpoint in "+key);
    if (key === "SENTRY_DSN" && (!/^[a-zA-Z0-9]+$/.test(endpoint.username) || !/\/\d+$/.test(endpoint.pathname))) {
      throw Error("SENTRY_DSN must be a public browser DSN");
    }
  }
  if (!rehearsal) {
    if (!/^0x[0-9a-f]{64}$/i.test(profile.VENUE_GENESIS_HASH) || /^0x0+$/i.test(profile.VENUE_GENESIS_HASH)) throw Error("Invalid or placeholder genesis");
    for (const key of ["VENUE_GATEWAY_URL","VENUE_RPC_URL","VENUE_GATEWAY_WS_URL","INDEXER_URL","STATUS_FEED_URL","VENUE_FALLBACK_RPC_URL"]) {
      if (!profile[key]) continue;
      const host = new URL(profile[key]).hostname.toLowerCase().replace(/\.$/,"");
      if (/\.(invalid|test|example)$|(^|\.)example\.(org|com|net)$/.test(host)) throw Error("Invalid host or fixture in "+key);
    }
  }
  return {profile,profileSha256:sha(file)};
}

function pack(tag, destination) {
  const output = resolve(destination);
  if (output === process.cwd() || output.startsWith(process.cwd()+sep) || existsSync(output)) {
    throw Error("Use a new output directory outside the checkout");
  }
  const {beta,...source} = sourceFor(tag);
  const {profile,profileSha256} = publicProfile(source.rehearsal);
  // Exclude ambient VITE_*, signing, pinning and server credentials.
  const env = {PATH:process.env.PATH, HOME:process.env.HOME, TZ:"UTC", LANG:"C", NODE_ENV:"production"};
  const ipfsVersion = execFileSync("ipfs",["version","--number"],{env,encoding:"utf8"}).trim();
  if (ipfsVersion !== kubo) throw Error("Use Kubo "+kubo);
  execFileSync(process.execPath,["scripts/build-ipfs.mjs"],{env:{...env,...profile,RELEASE_STAGE:beta ? "beta" : ""},stdio:"inherit"});
  const manifest = verifyArtifact("dist-ipfs");
  if (manifest.source.commit !== source.commit || manifest.source.dirty) throw Error("Build source differs from release tag");
  const stage = mkdtempSync(join(dirname(output),"."+basename(output)+"-"));
  const repo = mkdtempSync(join(tmpdir(),"orderbook-kubo-"));
  const ipfs = (args, options={}) => execFileSync("ipfs",args,{env:{...env,IPFS_PATH:repo},encoding:"utf8",...options});
  try {
    const site = join(stage,"site");
    cpSync("dist-ipfs",site,{recursive:true});
    ipfs(["init","--empty-repo","--profile=test"]);
    const cid = ipfs(["--offline","add","-Qr","--pin=false",...importer,site]).trim();
    if (!cidPattern.test(cid)) throw Error("Unexpected release CID");
    const car = join(stage,"site.car");
    const fd = openSync(car,"wx");
    try { ipfs(["--offline","dag","export",cid],{stdio:["ignore",fd,"inherit"]}); }
    finally { closeSync(fd); }
    const record = {...source,network:profile.NETWORK,genesisHash:profile.VENUE_GENESIS_HASH,profileSha256,
      node:process.versions.node,kubo, cid,manifestSha256:sha(join(site,"ipfs-release.json")),carSha256:sha(car)};
    writeFileSync(join(stage,"release.json"),JSON.stringify(record,null,2)+"\n");
    renameSync(stage, output);
    console.log(`${tag} ${source.commit} ${cid}`);
  } finally {
    rmSync(repo,{recursive:true,force:true}); rmSync(stage,{recursive:true,force:true});
  }
}

function verifiedRecord(dir) {
  const site = join(dir,"site");
  const manifest = verifyArtifact(site);
  const record = json(join(dir,"release.json"));
  if (manifest.source.dirty || record.commit !== manifest.source.commit || !cidPattern.test(record.cid) ||
      record.manifestSha256 !== sha(join(site,"ipfs-release.json")) || record.carSha256 !== sha(join(dir,"site.car"))) {
    throw Error("Release record disagrees with package or CAR");
  }
  return record;
}

try {
  const [action, first, second, ...rest] = process.argv.slice(2);
  if (!first || !second || rest.length) throw Error("Expected pack TAG NEW_OUTPUT or compare FIRST SECOND");
  if (action === "pack") pack(first,second);
  else if (action === "compare") {
    const record = verifiedRecord(first);
    if (!isDeepStrictEqual(record,verifiedRecord(second))) throw Error("Independent builds differ");
    console.log(`Independent builds agree: ${record.commit} ${record.cid}`);
  } else throw Error("Unknown release action");
} catch (error) { console.error(error.message); process.exitCode=1; }
