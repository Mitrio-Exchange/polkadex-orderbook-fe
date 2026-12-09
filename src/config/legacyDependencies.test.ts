import packages from "../../package.json";
import vite from "../../vite.config.ts?raw";
import entry from "../main.tsx?raw";
import hooks from "../core/hooks/index.ts?raw";
import setup from "../core/hooks/useAddProxyAccount.ts?raw";
import wallet from "../core/providers/user/connectWalletProvider/index.tsx?raw";
import { QUERY_KEYS } from "../core/constants/queryKeys";
import mnemonic from "../core/hooks/useImportProxyMnemonic.ts?raw";
import session from "../core/providers/user/sessionProvider/provider.tsx?raw";
import helpers from "../core/helpers/index.ts?raw";
import { formatDisplay } from "../format";
import incoming from "../lib/hyperbridge/ethereumToSubstrate.ts?raw";
import outgoing from "../lib/hyperbridge/substrateToEthereum.ts?raw";

const { readFileSync } = globalThis.process.getBuiltinModule("node:fs");
const example = readFileSync(".env.example", "utf8");

const sources = import.meta.glob("/src/**/*.{ts,tsx}", { query: "?raw", import: "default" });

it("keeps supported account hooks and removes the Drive setup and query paths", () => {
  expect(hooks).toContain("useImportProxyAccount");
  expect(wallet).toContain("downloadKeyBackup");
  expect(helpers).not.toContain("tryUnlockTradeAccount");
  expect(formatDisplay("1")).toBeTruthy();
  expect(QUERY_KEYS.markets()).toContain("markets");
  expect(Object.keys(QUERY_KEYS).filter(key => /google/i.test(key))).toEqual([]);
  for (const source of [wallet, hooks, setup]) {
    expect(source).not.toMatch(/GoogleDrive|GDrive|useImportGoogle|useBackupTradingAccount|useConnectGoogle/);
  }
});

it("drops empty translation startup and Drive build settings", () => {
  expect(entry).toContain("./App");
  expect(entry).not.toContain("./i18n");
  expect(example).not.toMatch(/^GOOGLE_(API_KEY|CLIENT_ID)=/m);
});

it.each([
  "i18n.ts",
  "core/index.ts",
  "core/validations/marketConfig.ts",
  "format/balances.ts",
  "core/helpers/tryUnlockTradeAccount.ts",
  "core/validations/index.ts",
  "core/helpers/noop.ts",
  "lib/hyperbridge/useEvmTokenBalance.ts",
  "core/hooks/useBackupTradingAccount.ts",
  "core/hooks/useConnectGoogle.ts",
  "core/hooks/useGoogleTradingAccounts.ts",
  "core/hooks/useImportGoogleAccount.ts",
  "core/hooks/useRemoveGoogleTradingAccount.ts",
  "core/hooks/useLimitOrder.tsx",
  "core/hooks/useMarketOrder.tsx",
  "core/hooks/useOrderbookTable.ts",
  "core/hooks/useExtensionAccountFromBrowserAccount.ts",
])("retires the unused module %s", path => {
  expect("/src/main.tsx" in sources).toBe(true);
  expect(`/src/${path}` in sources).toBe(false);
});

it.each([
  "i18next", "react-i18next", "i18next-browser-languagedetector", "i18next-http-backend",
  "formik", "yup", "friendly-username-generator", "d3-array", "d3-time-format",
  "lodash", "styled-components", "styled-system",
])("removes the direct dependency and Vite preload for %s", name => {
  expect(packages.dependencies.react).toBeTruthy();
  expect(packages.dependencies).not.toHaveProperty(name);
  expect(vite).not.toContain('"' + name + '"');
});

it.each(Object.entries({ setup, session, mnemonic, incoming, outgoing }))(
  "keeps transaction and account details out of console.log in %s", (_name, source) => {
    expect(source).toContain("export");
    expect(source).not.toMatch(/(?:^\s*|=>\s*)console\.log\s*\(/m);
  },
);
