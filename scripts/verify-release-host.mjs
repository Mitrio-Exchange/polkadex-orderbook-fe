import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";

const sha = bytes => createHash("sha256").update(bytes).digest("hex");

// The trusted record is supplied separately. A host cannot attest to itself.
export async function verifyHost(record, origin, request = fetch) {
  const base = new URL(origin);
  if ((base.protocol !== "https:" && !(base.protocol === "http:" && ["127.0.0.1","[::1]","localhost"].includes(base.hostname))) ||
      base.username || base.password || base.search || base.hash) throw Error("Use an HTTPS directory URL");
  if (/^\/(ipfs|ipns)(\/|$)/i.test(decodeURIComponent(base.pathname))) throw Error("Use an isolated origin, not a shared gateway path");
  if (!base.pathname.endsWith("/")) throw Error("Directory URL must end in /");
  const bytes = async name => {
    const response = await request(new URL(name,base), {redirect:"error", cache:"no-store",signal:AbortSignal.timeout(30000)});
    if (!response.ok) throw Error(`HTTP ${response.status} at ${name || "directory root"}`);
    return Buffer.from(await response.arrayBuffer());
  };
  const raw = await bytes("ipfs-release.json");
  if (sha(raw) !== record.manifestSha256) throw Error("Served release stamp differs");
  const stamp = JSON.parse(raw);
  if (stamp.source?.commit !== record.commit || stamp.source.dirty !== false || !stamp.files?.["index.html"]) throw Error("Wrong served release source");
  for (const [name,hash] of [["",stamp.files["index.html"]],...Object.entries(stamp.files)]) {
    if (name && !name.split("/").every(part=>/^[\w-][\w.-]*$/.test(part))) throw Error("Invalid asset path in release stamp");
    if (sha(await bytes(name)) !== hash) throw Error("Served bytes differ at "+(name || "directory root"));
  }
  return Object.keys(stamp.files).length;
}
// The same release record must be obtained independently of all serving origins.
export async function verifyHosts(record, origins, request = fetch) {
  if (!origins.length) throw Error("Supply at least one release directory URL");
  const identities = origins.map(origin => new URL(origin).origin);
  if (new Set(identities).size !== origins.length) throw Error("Supply distinct origins for the hosting drill");
  const counts = [];
  for (const origin of origins) {
    try { counts.push(await verifyHost(record, origin, request)); }
    catch (error) { throw Error(`Verification failed for ${new URL(origin).origin}: ${error.message}`, {cause:error}); }
  }
  return counts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const origins = process.argv.slice(3);
    const counts = await verifyHosts(JSON.parse(readFileSync(process.argv[2],"utf8")), origins);
    origins.forEach((url, i) => console.log(`Verified the directory root, release stamp and ${counts[i]} files at ${url}`));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
