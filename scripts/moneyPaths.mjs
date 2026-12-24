// The files whose changes are always checked as MONEY, whatever the pull request says about its
// level (docs/HANDOVER.md section 7). A name that ends with "/" is a folder and all that is in it.
// Any other name is one file, with its tests: src/pages/Trade.tsx also covers Trade.pro.test.tsx.
//
// Add a file here when it builds, signs, submits, interprets or follows an order or a transaction,
// works with an amount, balance, fee, price or limit, touches a key, wallet, session or login, or
// changes a release, a deploy or a check. If unsure, add it. scripts/moneyPaths.test.mjs finds a new
// file that signs, submits or works out an amount and is missing here. A branch is also judged by the
// list of the branch it targets, so a file taken off the list here counts until that is merged.
export const MONEY_PATHS = [
  // The exchange, the chain and everything read from or sent to them.
  "src/venue/",
  "src/core/",
  "src/format/",
  "src/providers/",
  "src/config/",
  "src/main.tsx",
  "src/App.tsx",
  "src/lib/account/",
  "src/lib/amount/",
  "src/lib/bridge/",
  "src/lib/chain/",
  "src/lib/chart/",
  "src/lib/connect/",
  "src/lib/demo/",
  "src/lib/export/",
  "src/lib/faucet/",
  "src/lib/hyperbridge/",
  "src/lib/indexer/",
  "src/lib/network/",
  "src/lib/orders/",
  "src/lib/trade/",
  "src/lib/trading/",
  "src/lib/wallet/",
  "src/lib/format.ts",
  "src/lib/maintenance.ts",
  // What may leave the browser in an error report.
  "src/lib/sentry.ts",
  "src/lib/sentryReplayPolicy.ts",
  "src/lib/telemetryPrivacy.ts",

  // Screens that sign, submit or follow an order, a transfer or a key, or that work with prices.
  "src/components/account/",
  "src/components/bridge/",
  "src/components/trading/AdvancedOrderReview.tsx",
  "src/components/trading/AllMarketsCancel.tsx",
  "src/components/trading/CancelAllOrdersButton.tsx",
  "src/components/trading/CancelOrderButton.tsx",
  "src/components/trading/OrderOptions.tsx",
  "src/components/trading/OrderReadinessStatus.tsx",
  "src/components/trading/OrderRecovery.tsx",
  "src/components/trading/OrderSizingControls.tsx",
  "src/components/trading/OrderbookSide.tsx",
  "src/components/trading/PriceChart.tsx",
  "src/components/wallet/",
  "src/features/connect/",
  "src/features/simpleTrade/",
  "src/pages/Bridge.tsx",
  "src/pages/Demo.tsx",
  "src/pages/Deposit.tsx",
  "src/pages/ExitRecovery.tsx",
  "src/pages/Faucet.tsx",
  "src/pages/History.tsx",
  "src/pages/Home.tsx",
  "src/pages/Markets.tsx",
  "src/pages/Swap.tsx",
  "src/pages/Trade.tsx",
  "src/pages/TradingAccounts.tsx",
  "src/pages/Transfer.tsx",
  "src/pages/Wallet.tsx",

  // Release, deploy, CI and the checks themselves.
  ".env.example",
  ".env.ipfs.example",
  ".github/actions/",
  ".github/workflows/",
  ".npmrc",
  ".nvmrc",
  "deploy/",
  "e2e/ipfs.config.ts",
  "e2e/layout.config.ts",
  "e2e/lib/",
  "e2e/maintenance.config.ts",
  "e2e/package-lock.json",
  "e2e/package.json",
  "e2e/playwright.config.ts",
  "e2e/scripts/",
  "e2e/tsconfig.json",
  "e2e/wallet-draft.config.ts",
  "index.html",
  "package.json",
  "scripts/",
  "tsconfig.json",
  "vite.config.ts",
  "vitest.config.ts",
  "yarn.lock",
];

// Words and looks that happen to live in a folder above. Exactly these files, with their own tests.
export const NOT_MONEY = ["src/config/brand.ts", "src/config/legal.ts"];

const stem = (path) => {
  const slash = path.lastIndexOf("/") + 1;
  const dot = path.indexOf(".", slash + 1);
  return dot < 0 ? path : path.slice(0, dot);
};
const names = (entry, path) => (entry.endsWith("/") ? path.startsWith(entry) : stem(entry) === stem(path));

/** Documents are never MONEY: what a file says about money moves none. */
export const isMoneyPath = (path) =>
  !/\.md$/i.test(path) && !NOT_MONEY.some((entry) => path === entry || path === entry.replace(/\.ts$/, ".test.ts")) && MONEY_PATHS.some((entry) => names(entry, path));
