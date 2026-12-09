import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function journeyResult({ stats, errors }) {
  if (!Array.isArray(errors) || errors.length || !Number.isSafeInteger(stats?.expected) || stats.expected < 1 ||
      stats.unexpected !== 0 || stats.flaky !== 0 || stats.skipped !== 0) {
    throw new Error("Journey incomplete. Inspect failed, skipped and flaky cases in the run.");
  }
  return stats.expected;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(`Completed ${journeyResult(JSON.parse(readFileSync(process.argv[2], "utf8")))} testnet journey cases.`);
}
