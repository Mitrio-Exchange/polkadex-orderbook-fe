import { createHash } from "node:crypto";
import { readFileSync, readdirSync, lstatSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ipfsPolicy } from "./ipfsPolicy.mjs";
import { JSDOM } from "jsdom";

const STAMP = "ipfs-release.json";
const inventory = (dir) => {
  const files = {};
  const walk = (prefix) => {
    for (const name of readdirSync(join(dir, prefix)).sort()) {
      const relative = prefix ? `${prefix}/${name}` : name;
      const path = join(dir, relative);
      const stat = lstatSync(path);
      if (stat.isSymbolicLink()) throw new Error(`Release symlink: ${relative}`);
      if (name.startsWith(".") || name.endsWith(".map")) throw new Error(`Release file not permitted: ${relative}`);
      if (stat.isDirectory()) walk(relative);
      else if (!stat.isFile()) throw new Error(`Release file not permitted: ${relative}`);
      else if (relative !== STAMP) files[relative] = createHash("sha256").update(readFileSync(path)).digest("hex");
    }
  };
  walk("");
  return files;
};

const checkDocument = (dir, files) => {
  const localAsset = (ref) => {
    if (typeof ref !== "string" || !ref.startsWith("./") || ref.includes("..") || /[?#\\]/.test(ref)) {
      throw new Error("IPFS assets must use package-relative ./ paths");
    }
    if (!files[ref.slice(2)]) throw new Error(`IPFS asset missing: ${ref}`);
  };
  const html = readFileSync(join(dir, "index.html"), "utf8");
  if (/%(?:BRAND_[A-Z_]+|BASE_URL)%/.test(html)) throw new Error("Unresolved HTML placeholder");
  const dom = new JSDOM(html);
  try {
    const doc = dom.window.document;
    const policies = doc.querySelectorAll('meta[http-equiv="Content-Security-Policy" i]');
    const policy = policies[0];
    const resource = doc.querySelector("base, script, link, style, iframe, img, object");
    if (policies.length !== 1 || policy.parentElement !== doc.head ||
        policy.getAttribute("content") !== ipfsPolicy ||
        (resource && !(policy.compareDocumentPosition(resource) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING))) {
      throw new Error("IPFS document needs its enforcing content policy before resources");
    }
    if (!doc.querySelector('script[type="module"][src]')) throw new Error("IPFS entry module missing");
    for (const element of doc.querySelectorAll("script[src], link[href]")) localAsset(element.getAttribute("src") ?? element.getAttribute("href"));
    const manifest = JSON.parse(readFileSync(join(dir, "site.webmanifest"), "utf8"));
    if (manifest.start_url !== "./#/markets" || manifest.scope !== "./" || !manifest.icons?.length) throw new Error("Non-portable IPFS web manifest");
    manifest.icons.forEach((icon) => localAsset(icon.src));
  } finally { dom.window.close(); }
};

export const stampArtifact = (dir, source) => {
  const files = inventory(dir);
  checkDocument(dir, files);
  if (!/^[a-f0-9]{40}$/.test(source.commit) || typeof source.dirty !== "boolean") throw new Error("Invalid source identity");
  const manifest = { version: 1, mode: "ipfs", source, files };
  writeFileSync(join(dir, STAMP), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
};

// Detects changed package bytes. This is not a publisher signature or chain proof.
export const verifyArtifact = (dir) => {
  const manifest = JSON.parse(readFileSync(join(dir, STAMP), "utf8"));
  const files = inventory(dir);
  checkDocument(dir, files);
  if (manifest.version !== 1 || manifest.mode !== "ipfs" || !/^[a-f0-9]{40}$/.test(manifest.source?.commit) ||
    typeof manifest.source?.dirty !== "boolean" || !manifest.files ||
    JSON.stringify(Object.keys(files).sort()) !== JSON.stringify(Object.keys(manifest.files).sort())) throw new Error("Release files or format changed");
  for (const [name, hash] of Object.entries(files)) {
    if (manifest.files[name] !== hash) throw new Error(`Release digest differs: ${name}`);
  }
  return manifest;
};
