import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, relative, sep } from "node:path";
import { gunzipSync, brotliDecompressSync } from "node:zlib";

const serverCredential = /^(?:VITE_|NEXT_PUBLIC_)?(?:GATEWAY_SECRET|FAUCET_API_KEY|SENTRY_AUTH_TOKEN|NPM_TOKEN|NODE_AUTH_TOKEN|GITHUB_TOKEN)$/;
const privateKey = /-----BEGIN ([A-Z0-9 ]*PRIVATE KEY)-----\s+[A-Za-z0-9+/=\s]{32,}-----END \1-----/;
const providerCredential = /(?:sntry[su]_[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{36}|npm_[A-Za-z0-9]{36})/;
const privateFile = /^(?:\.env(?:\.|$)|.*\.(?:map|pem|key|p12|pfx)$)/i;

export function checkBrowserOutput(directory, env = {}, htmlEntries = ["index.html"]) {
  const literals = Object.entries(env)
    .filter(([key, value]) => serverCredential.test(key) && typeof value === "string" && value.length)
    .map(([, value]) => Buffer.from(value));

  function checkBytes(bytes) {
    const text = bytes.toString("latin1");
    if (literals.some(value => bytes.includes(value)) || providerCredential.test(text) || privateKey.test(text)) {
      throw new Error("Browser output contains credential material.");
    }
  }

  if (!lstatSync(directory).isDirectory() || !htmlEntries.length) {
    throw new Error("Expected a browser output directory with an HTML entry.");
  }
  const missingEntries = new Set(htmlEntries);
  let count = 0;
  function walk(path) {
    const stat = lstatSync(path);
    if (stat.isDirectory()) {
      for (const child of readdirSync(path)) walk(join(path, child));
      return;
    }
    const name = basename(path);
    if (!stat.isFile() || privateFile.test(name.replace(/\.(?:gz|br)$/i, ""))) {
      throw new Error("Browser output contains a nonpublic file or link.");
    }
    const bytes = readFileSync(path);
    checkBytes(bytes);
    const options = { maxOutputLength: 64 * 1024 * 1024 };
    if (/\.gz$/i.test(name)) checkBytes(gunzipSync(bytes, options));
    if (/\.br$/i.test(name)) checkBytes(brotliDecompressSync(bytes, options));
    missingEntries.delete(relative(directory, path).split(sep).join("/"));
    count++;
  }

  walk(directory);
  if (missingEntries.size) throw new Error("Missing HTML entry: " + [...missingEntries].join(", "));
  return count;
}
