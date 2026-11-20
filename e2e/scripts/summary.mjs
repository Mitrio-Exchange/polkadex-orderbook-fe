// One line per test from Playwright's JSON report: outcome, file, title, seconds, its annotations,
// and the first line of its error. Usage: node scripts/summary.mjs <results.json>
import { readFileSync } from "node:fs";

const report = JSON.parse(readFileSync(process.argv[2], "utf8"));
const lines = [];
const walk = (suite, file) => {
  for (const spec of suite.specs ?? []) {
    for (const t of spec.tests ?? []) {
      const r = t.results?.[t.results.length - 1] ?? {};
      const outcome = { expected: "PASS", unexpected: "FAIL", skipped: "SKIP", flaky: "FLAKY" }[t.status] ?? t.status;
      const notes = [...(t.annotations ?? []), ...(r.annotations ?? [])].map((a) => `${a.type}: ${a.description ?? ""}`).join("; ");
      const error = (r.error?.message ?? "").split("\n").find((l) => l.trim()) ?? "";
      lines.push(`${outcome} ${file} :: ${spec.title} (${Math.round((r.duration ?? 0) / 1000)}s)${notes ? ` [${notes}]` : ""}${error ? ` ERROR ${error.replace(/\u001b\[[0-9;]*m/g, "").slice(0, 300)}` : ""}`);
    }
  }
  for (const child of suite.suites ?? []) walk(child, child.file ?? file);
};
for (const suite of report.suites ?? []) walk(suite, suite.file ?? suite.title);
const count = (o) => lines.filter((l) => l.startsWith(o)).length;
console.log(lines.join("\n"));
console.log(`e2e: ${count("PASS")} passed, ${count("FAIL")} failed, ${count("SKIP")} skipped, ${count("FLAKY")} flaky of ${lines.length}`);
