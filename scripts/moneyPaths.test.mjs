// Tests for scripts/moneyPaths.mjs: the list of files whose changes are always checked as MONEY.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isMoneyPath, MONEY_PATHS, NOT_MONEY } from "./moneyPaths.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const files = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 }).split("\0").filter(Boolean);

test("every entry names a file or a folder that exists", () => {
  for (const path of [...MONEY_PATHS, ...NOT_MONEY]) assert.ok(existsSync(join(root, path)), path);
});

test("covers what the CEO named", () => {
  for (const path of ["src/venue/rest.ts", "src/lib/account/keyLock.ts", "src/lib/wallet/a.ts", "src/lib/trade/a.ts", "src/lib/trading/a.ts",
    "src/lib/orders/a.ts", "src/lib/amount/a.ts", "src/lib/bridge/a.ts", "src/lib/hyperbridge/a.ts", "src/lib/chain/a.ts",
    "src/core/providers/user/a.tsx", "scripts/check-tdd.mjs", "scripts/moneyPaths.mjs", ".github/workflows/ci.yml", "deploy/switch-release.py",
    "package.json", "yarn.lock", ".npmrc", "tsconfig.json", "e2e/package-lock.json", "e2e/lib/wallet.ts",
    "src/main.tsx", "src/format/display.ts", "src/lib/export/csv.ts", "src/lib/chart/udf.ts", "src/components/trading/PriceChart.tsx",
    "src/config/display.ts", "src/config/legal.fees.ts"]) assert.ok(isMoneyPath(path), path);
});

test("a test, a sibling and a test fixture belong to the file they are about", () => {
  for (const path of ["src/pages/Trade.tsx", "src/pages/Trade.pro.test.tsx", "src/venue/fixtures/order.json"]) assert.ok(isMoneyPath(path), path);
});

test("leaves words, looks, docs and other pages alone", () => {
  for (const path of ["src/copy/keyLock.ts", "src/index.css", "src/pages/Help.tsx", "src/pages/TradeNews.tsx", "src/components/common/ListState.tsx",
    "src/config/brand.ts", "src/config/legal.test.ts", "e2e/layout/header.spec.ts", "src/venue/README.md", "deploy/README.md", "docs/HANDOVER.md", "design/a.html", "public/og.png",
    "src/lib/accounting.ts"]) assert.ok(!isMoneyPath(path), path);
});

/*
  The list cannot fall behind the code. Anything that signs, submits, opens a key, or follows a
  transaction uses one of these names, so a new file that does is found here and has to be listed.
*/
const ACTS = /signAndSend|signRaw|signPayload|\.sign\(|\.tx\.|useSigningGate|pairOrUndefined|\.unlock\(|[mM]nemonic|[jJ]ournal|sendTransaction|writeContract|onRegisterTradeAccount|\buse(?:CreateOrder|SimpleOrder|CancelOrder|CancelAllOrders|CancelRecovery|OrderRecovery|StopWaitingTrade|Withdraw|Deposit\w*|AddProxyAccount|RemoveProxyAcccount|ImportProxyAccount\w*|DeviceRemovalRecovery|DeviceSetup|Transactions)\b/;
test("every file that signs, submits or follows a transaction is on the list", () => {
  const code = files.filter((path) => /^src\/.*\.tsx?$/.test(path) && !/\.test\.|^src\/(?:copy|test)\//.test(path));
  const acting = code.filter((path) => ACTS.test(readFileSync(join(root, path), "utf8")));
  assert.ok(acting.length > 60, `only ${acting.length} files found, so the pattern no longer reads the code`);
  assert.deepEqual(acting.filter((path) => !isMoneyPath(path)), []);
});

test("every file that works out or formats an amount is on the list, or shows one that core worked out", () => {
  const maths = files.filter((path) => /^src\/.*\.tsx?$/.test(path) && !/\.test\.|^src\/(?:copy|test)\//.test(path))
    .filter((path) => /from "@\/lib\/amount|\bBigInt\(|\b\d+n\b/.test(readFileSync(join(root, path), "utf8")));
  assert.ok(maths.length > 30, `only ${maths.length} files found`);
  assert.deepEqual(maths.filter((path) => !isMoneyPath(path)), []);
});
