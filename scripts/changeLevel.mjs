// The level of a change: MONEY, NORMAL or LIGHT (docs/HANDOVER.md section 7).
//
// The pull request states it on a line of its own, with the reason:
//   Level: NORMAL - the list shows one more column of server data
// The line can only ask for more. A change to a file in scripts/moneyPaths.mjs is MONEY whatever the
// line says, and so is a change whose line is missing or cannot be read.
//
// As a command, `node scripts/changeLevel.mjs [base head]` reads the description from PR_BODY and
// prints the level that counts. It fails when the line or its reason is missing.
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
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

/** The level that counts, and the MONEY files that raised it: by this list, or by the list at the fork. */
export async function changeLevel(body, paths, fork) {
  const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const wasMoney = fork ? await isMoneyAt(fork, git) : () => false;
  const money = paths.filter((path) => isMoneyPath(path) || wasMoney(path));
  return { level: money.length ? "MONEY" : statedLevel(body)?.level ?? "MONEY", money };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [base, head] = process.argv.slice(2);
  const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 26 });
  // Without renames, so a file that leaves a MONEY folder is seen at both ends.
  const paths = base ? git("diff", "--name-only", "--no-renames", "-z", `${base}...${head}`).split("\0").filter(Boolean) : [];
  const stated = statedLevel(process.env.PR_BODY);
  const { level, money } = await changeLevel(process.env.PR_BODY, paths, base && git("merge-base", base, head).trim());
  if (stated && stated.level !== level) {
    console.error(`This is a MONEY change, not ${stated.level}, because of these files (scripts/moneyPaths.mjs):`);
    for (const path of money) console.error(`  ${path}`);
  }
  if (!stated || stated.reason.length < 10) {
    console.error("The description needs a line such as 'Level: NORMAL - <why, in ten characters or more>'. The level is MONEY, NORMAL or LIGHT.");
    process.exitCode = 1;
  }
  console.log(level);
}
