import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { nodePolyfills } from "vite-plugin-node-polyfills";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

// These @aksumite packages ship a complete CommonJS build (their `main`) but a broken
// ESM build (their `module`): e.g. @aksumite/utils's .mjs has no `default` export while
// dependents import it as a default. They declare no "exports" map, so Vite/esbuild
// would otherwise prefer the broken ESM and fail. Pin each to its CJS entry, which
// esbuild wraps with correct named + default interop (these were always consumed as
// CJS in the original webpack/Next app). require.resolve() returns the CJS `main`.
// Exact-match (^name$) so any future subpath import still resolves normally.
const FORCE_CJS = [
  "@aksumite/utils",
  "@aksumite/chain-api",
  "@aksumite/local-wallets",
  "@aksumite/numericals",
  "@aksumite/react-providers",
  "@mitrabook/react-hooks",
];
const cjsPins = FORCE_CJS.map((name) => ({
  find: new RegExp(`^${name.replace(/[/\\^$*+?.()|[\]{}]/g, "\\$&")}$`),
  replacement: require.resolve(name),
}));

// The real backend logic from @orderbook/core is vendored into this app at src/core
// (and @orderbook/format at src/format), so the app is fully self-contained — it has
// NO dependency on the sibling Polkadex-Orderbook-Frontend repo and builds/deploys
// standalone (e.g. on Cloudflare Workers CI). To pull upstream changes, re-copy those
// two folders from packages/core/src and packages/format/src.
const CORE = path.resolve(__dirname, "src/core");
const FORMAT = path.resolve(__dirname, "src/format");

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  // helper: prefer VITE_-prefixed vars, then bare env, then default.
  const pe = (key: string, def = "") =>
    JSON.stringify(env[`VITE_${key}`] ?? env[key] ?? def);

  return {
    plugins: [
      react(),
      // aws-amplify v5 + @polkadot/* expect Node globals in the browser.
      nodePolyfills({
        globals: { Buffer: true, global: true, process: true },
        protocolImports: true,
      }),
    ],
    // @orderbook/core/config reads process.env.* at module load. Map the ones it uses.
    define: {
      "process.env.POLKADEX_CHAIN": pe("POLKADEX_CHAIN"),
      "process.env.GRAPHQL_URL": pe("GRAPHQL_URL"),
      "process.env.API_REGION": pe("API_REGION", "ap-south-1"),
      "process.env.GA_MEASUREMENT_ID": pe("GA_MEASUREMENT_ID", "G-PWZK8JEFLX"),
      "process.env.LANDING_PAGE": pe("LANDING_PAGE", "DOTUSDT"),
      "process.env.MAIN_URL": pe("MAIN_URL", "/trading"),
      "process.env.MAINTENACE_MODE": pe("MAINTENACE_MODE", "false"),
      "process.env.UNDER_MAINTENACE": pe("UNDER_MAINTENACE", ""),
      "process.env.ENABLE_LMP": pe("ENABLE_LMP", "false"),
      "process.env.IS_BRIDGE_ENABLED": pe("IS_BRIDGE_ENABLED", "true"),
      "process.env.BLOCKED_ASSETS": pe("BLOCKED_ASSETS", ""),
      "process.env.SUBSCAN_API": pe("SUBSCAN_API", ""),
      "process.env.SUBQUERY_URL": pe("SUBQUERY_URL"),
      "process.env.DISABLED_THEA_CHAINS": pe("DISABLED_THEA_CHAINS", ""),
      "process.env.DISABLED_FEATURES": pe("DISABLED_FEATURES", ""),
      "process.env.GOOGLE_API_KEY": pe("GOOGLE_API_KEY", ""),
      "process.env.GOOGLE_CLIENT_ID": pe("GOOGLE_CLIENT_ID", ""),
      "process.env.DEFAULT_THEA_SOURCE_CHAIN": pe("DEFAULT_THEA_SOURCE_CHAIN", "Polkadot"),
      "process.env.DEFAULT_THEA_DESTINATION_CHAIN": pe("DEFAULT_THEA_DESTINATION_CHAIN", "Polkadex"),
      "process.env.POLKADEX_FEATURE": pe("POLKADEX_FEATURE", ""),
    },
    resolve: {
      // Array form (ordered, first match wins) so the regex CJS pins can sit alongside
      // the string aliases.
      alias: [
        // Shim Next.js navigation (the only Next coupling inside core).
        { find: "next/navigation", replacement: path.resolve(__dirname, "src/shims/next-navigation.tsx") },
        // Pin broken-ESM @aksumite packages to their CJS build (see FORCE_CJS above).
        ...cjsPins,
        // Vendored core/format. Directory aliases (not index.ts) so EVERY subpath —
        // e.g. @orderbook/core/utils/orderbookService, @orderbook/core/API — resolves
        // to the right source file via Vite's index/extension resolution.
        { find: "@orderbook/core", replacement: CORE },
        { find: "@orderbook/format", replacement: FORMAT },
        // Keep "@" last: it only matches "@/..." (path boundary), not "@scope/pkg".
        { find: "@", replacement: path.resolve(__dirname, "src") },
      ],
      // Force these to a single copy from THIS app's node_modules. Vendored core pulls in
      // deep transitive deps; dedupe prevents duplicate React / React-Query / provider
      // instances (which would break context + hooks) if any nested copy sneaks in.
      dedupe: [
        "react", "react-dom", "react-i18next", "i18next",
        "@tanstack/react-query", "styled-components", "styled-system",
        "@aksumite/react-providers", "@aksumite/chain-api",
        "@aksumite/local-wallets", "@aksumite/utils", "@aksumite/numericals",
        "@aksumite/blockchain-api",
        "@polkadot/api", "@polkadot/types", "@polkadot/util", "@polkadot/util-crypto",
        "@polkadot/keyring", "@polkadot/extension-dapp", "@polkadot/extension-inject",
        "@polkadot/ui-keyring",
        "aws-amplify", "@aws-amplify/api", "@aws-amplify/auth",
        "bignumber.js", "lodash", "date-fns", "file-saver", "formik", "yup",
      ],
    },
    server: {
      port: 3000,
      // Everything is now inside this app; no need to allow sibling-repo paths.
      fs: { allow: [__dirname] },
    },
    optimizeDeps: {
      // core is TS source imported from outside root; pre-bundle its (mostly CJS) deps so
      // the dep scanner doesn't miss them and esbuild can interop-wrap them.
      include: [
        "@polkadot/api", "@polkadot/util", "@polkadot/util-crypto", "@polkadot/keyring",
        "@polkadot/extension-dapp", "@polkadot/extension-inject", "@polkadot/ui-keyring",
        "@polkadot/types", "aws-amplify", "@aws-amplify/api", "@aws-amplify/auth",
        "@aksumite/chain-api", "@aksumite/react-providers",
        "@aksumite/local-wallets", "@aksumite/utils", "@aksumite/numericals",
        "@aksumite/blockchain-api",
        // assets ships no root entry — only pre-bundle the subpath core actually uses.
        "@polkadot-cloud/assets/extensions",
        "bignumber.js", "lodash", "date-fns", "file-saver", "formik", "yup",
        "styled-components", "styled-system", "@tanstack/react-query", "react-i18next",
        "i18next",
      ],
      esbuildOptions: { target: "es2020" },
    },
    build: { target: "es2020", sourcemap: false, commonjsOptions: { transformMixedEsModules: true } },
  };
});
