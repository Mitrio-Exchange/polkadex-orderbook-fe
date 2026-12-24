// The level of a change: MONEY, NORMAL or LIGHT (docs/HANDOVER.md section 7).
//
// The pull request states it on a line of its own, with the reason:
//   Level: NORMAL - the list shows one more column of server data
// The line can only ask for more. A change to a file in scripts/moneyPaths.mjs is MONEY whatever the
// line says, and so is a change whose line is missing or cannot be read. A LIGHT line covers words and
// looks only (scripts/lightChange.mjs): anything more is at least NORMAL.
//
// As a command, `node scripts/changeLevel.mjs [base head]` reads the description from PR_BODY and
// prints the level that counts. It fails when the line or its reason is missing.
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isTestFile } from "./keptTests.mjs";
import { beyondLight } from "./lightChange.mjs";
import { isMoneyPath } from "./moneyPaths.mjs";

const LEVELS = ["LIGHT", "NORMAL", "MONEY"];
const LINE = /^\**Level:\**[ \t]+(MONEY|NORMAL|LIGHT)\b\**(?:[ \t]+-[ \t]+(.*))?/gm;

/** The highest level the description states and that line's reason, or null. HTML comments do not count. */
export function statedLevel(body) {
  const text = (body ?? "").replace(/\r/g, "").replace(/<!--[\s\S]*?(?:-->|$)/g, "");
  const stated = [...text.matchAll(LINE)].map(([, level, reason]) => ({ level, reason: (reason ?? "").trim() }));
  return stated.sort((a, b) => LEVELS.indexOf(b.level) - LEVELS.indexOf(a.level))[0] ?? null;
}

/** The list as it was at a commit, so a branch cannot take a file off it and change that file. */
async function isMoneyAt(fork, git) {
  let text;
  try { text = git("show", `${fork}:scripts/moneyPaths.mjs`); } catch { return () => false; }
  return (await import(`data:text/javascript,${encodeURIComponent(text)}`)).isMoneyPath;
}

/**
 * The level that counts, and the files that raised it: a MONEY file by this list or by the list at the
 * fork, or for a LIGHT line a file that is more than words and looks. `now` gives a file's text today.
 */
export async function changeLevel(body, paths, fork, now) {
  const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "ignore"] });
  const wasMoney = fork ? await isMoneyAt(fork, git) : () => false;
  const money = paths.filter((path) => isMoneyPath(path) || wasMoney(path));
  if (money.length) return { level: "MONEY", raisedBy: money };
  const stated = statedLevel(body)?.level ?? "MONEY";
  if (stated !== "LIGHT" || !fork) return { level: stated, raisedBy: [] };
  const before = (path) => { try { return git("show", `${fork}:${path}`); } catch { return null; } };
  const more = beyondLight(paths, before, now);
  return { level: more.length ? "NORMAL" : "LIGHT", raisedBy: more };
}

/** The changed paths without the tests that only moved, which say nothing about the level. */
export const withoutMovedTests = (paths, renames) => {
  const moved = new Set(renames.filter(({ from, to, same }) => same && isTestFile(from) && isTestFile(to)).flatMap(({ from, to }) => [from, to]));
  return paths.filter((path) => !moved.has(path) || isMoneyPath(path));
};

/** The output of `git diff --name-status -z -M` as { from, to, same }: one side is null for a new or a deleted file. */
export function readChanges(text) {
  const fields = text.split("\0");
  const changes = [];
  for (let i = 0; i < fields.length - 1;) {
    const status = fields[i++], path = fields[i++];
    if (status[0] === "R") changes.push({ from: path, to: fields[i++], same: status === "R100" });
    else if (status[0] === "C") { i += 1; changes.push({ from: null, to: fields[i - 1], same: false }); }
    else changes.push({ from: status === "A" ? null : path, to: status === "D" ? null : path, same: false });
  }
  return changes;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [base, head] = process.argv.slice(2);
  const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "ignore"] });
  const fork = base ? git("merge-base", base, head).trim() : undefined;
  // Without renames, so a file that leaves a MONEY folder is seen at both ends.
  const all = base ? git("diff", "--name-only", "--no-renames", "-z", fork, head).split("\0").filter(Boolean) : [];
  const paths = base ? withoutMovedTests(all, readChanges(git("diff", "--name-status", "-z", "-M", "-l0", fork, head))) : [];
  const now = (path) => { try { return git("show", `${head}:${path}`); } catch { return null; } };
  const stated = statedLevel(process.env.PR_BODY);
  const { level, raisedBy } = await changeLevel(process.env.PR_BODY, paths, fork, now);
  if (stated && stated.level !== level) {
    console.error(level === "MONEY" ? `This is a MONEY change, not ${stated.level}, because of these files (scripts/moneyPaths.mjs):`
      : "This is a NORMAL change, not LIGHT, because these files are more than words and looks (scripts/lightChange.mjs):");
    for (const path of raisedBy) console.error(`  ${path}`);
  }
  if (!stated || stated.reason.length < 10) {
    console.error("The description needs a line such as 'Level: NORMAL - <why, in ten characters or more>'. The level is MONEY, NORMAL or LIGHT.");
    process.exitCode = 1;
  }
  console.log(level);
}
