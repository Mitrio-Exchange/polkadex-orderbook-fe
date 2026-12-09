import { readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const lockfiles = ["yarn.lock", "e2e/package-lock.json"];
const identity = ({ lockfile, name, version, id }) => JSON.stringify([lockfile, name, version, id]);
const nonempty = value => typeof value === "string" && value.trim().length > 0;

export function auditFindings(report, root) {
  const missing = new Set(lockfiles);
  const findings = new Map();
  for (const { source, packages } of report.results) {
    const lockfile = relative(root, source.path);
    if (source.type !== "lockfile" || !missing.delete(lockfile) || !Array.isArray(packages) || !packages.length) {
      throw new Error("Incomplete or unexpected lockfile scan.");
    }
    for (const entry of packages) {
      const { ecosystem, name, version } = entry.package;
      if (ecosystem !== "npm" || !nonempty(name) || !nonempty(version)) throw new Error("Invalid npm package.");
      const advisories = entry.vulnerabilities === undefined ? [] : entry.vulnerabilities;
      if (!Array.isArray(advisories)) throw new Error("Invalid vulnerability list.");
      for (const advisory of advisories) {
        if (!nonempty(advisory.id)) throw new Error("Missing advisory ID.");
        const finding = { lockfile, name, version, id: advisory.id, severity: advisory.database_specific?.severity || "UNKNOWN" };
        findings.set(identity(finding), finding);
      }
    }
  }
  if (missing.size) throw new Error("Missing required lockfile scan.");
  return [...findings.values()].sort((left, right) => identity(left).localeCompare(identity(right)));
}

export function pendingFindings(head, base = []) {
  const previous = new Set(base.map(identity));
  return head.filter(finding => !previous.has(identity(finding)));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  if (![2, 4].includes(args.length)) throw new Error("Expected head report and root, optionally base report and root.");
  const read = (file, root) => auditFindings(JSON.parse(readFileSync(file, "utf8")), root);
  const head = read(args[0], args[1]);
  const base = args.length === 4 ? read(args[2], args[3]) : [];
  const pending = pendingFindings(head, base);
  console.log(head.length + " advisory matches across both lockfiles; " + pending.length + " block this check.");
  for (const { lockfile, name, version, id, severity } of pending) {
    console.log([lockfile, name, version, id, severity].join(" "));
  }
  if (pending.length) process.exitCode = 1;
}
