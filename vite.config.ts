import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { nodePolyfills } from "vite-plugin-node-polyfills";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

import { buildDefines, buildRuntimeConfig, findMissingRequired, findUnknownKeys } from "./src/config/envKeys";
import { selectNetworkProfile } from "./src/config/networkProfile";
import { ipfsBuildProblems, isIpfsMode } from "./src/config/hosting";
import { devProxies } from "./src/config/datafeedProxy";
import { checkBrowserOutput } from "./scripts/browserSecurity.mjs";
import { brandHtml } from "./scripts/viteBrandHtml";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

// These @aksumite packages ship a complete CommonJS build (their `main`) but a broken
// ESM build (their `module`): e.g. @aksumite/utils's .mjs has no `default` export while
// dependents import it as a default. They declare no "exports" map, so Vite/esbuild
// would otherwise prefer the broken ESM and fail. Pin each to its CJS entry, which
// esbuild wraps with correct named + default interop (these were always consumed as
// CJS in the original webpack/Next app). require.resolve() returns the CJS `main`.
// Exact-match (^name$) so any future subpath import still resolves normally.
// Each entry is a list of ACCEPTABLE NAMES for one package, best first. Normally
// that is a single name; the shape exists because a package can be renamed out
// from under this file, and require.resolve() THROWS at config load, so a name
// that is briefly wrong takes the whole build down before Vite starts with a
// stack trace pointing here rather than at the dependency that moved.
//
// It carried ["@mitrioapp/react-hooks", "@mitrabook/react-hooks"] through the
// scope migration and earned the shape: this app gets react-hooks TRANSITIVELY
// via @aksumite/react-providers, so it does not control when the name flips, and
// for a while the correct install still resolved the old one. The alternative
// was dropped on 2026-09-15 once @aksumite/react-providers 1.0.5 was installed
// and @mitrabook left the lockfile entirely. Keep the list-of-lists: the next
// rename will want it.
//
// Still strict about the thing that matters. If NONE of a group resolves, that is
// a real missing dependency and it throws, because silently dropping a pin loses
// the CJS interop fix and reappears later as a runtime interop bug, which is far
// more expensive to find than a failed build.
// Keep react-providers and local-wallets on their ES module entries so only
// the local wallet implementation is included in production.
const FORCE_CJS: string[][] = [
  ["@aksumite/utils"],
  ["@aksumite/numericals"],
  ["@mitrioapp/react-hooks"],
];
const cjsPins = FORCE_CJS.map((candidates) => {
  for (const name of candidates) {
    let resolved: string;
    try {
      resolved = require.resolve(name);
    } catch {
      continue;
    }
    return {
      find: new RegExp(`^${name.replace(/[/\\^$*+?.()|[\]{}]/g, "\\$&")}$`),
      replacement: resolved,
    };
  }
  throw new Error(
    `vite.config: none of [${candidates.join(", ")}] could be resolved. ` +
      `If a package was renamed, add the new name to FORCE_CJS; otherwise this ` +
      `is a missing dependency and the CJS interop pin would have been lost.`,
  );
});

// The data layer lives in this app at src/core (and display formatting at src/format),
// forked from OFE on 2026-08-07 and MM's own code since (FORK.md). The app is fully
// self-contained: NO dependency on the sibling Orderbook-Frontend repo, builds and
// deploys standalone from a clean checkout. Upstream fixes are applied by hand, not
// re-copied; scripts/check-upstream.sh reports what moved.
const CORE = path.resolve(__dirname, "src/core");
const FORMAT = path.resolve(__dirname, "src/format");

export default defineConfig(({ mode }) => {
  const env = selectNetworkProfile(loadEnv(mode, process.cwd(), ""), mode);
  const ipfs = isIpfsMode(mode);
  if (ipfs) {
    const problems = ipfsBuildProblems(buildRuntimeConfig(env));
    if (problems.length) throw new Error(`IPFS build settings:\n${problems.join("\n")}\nSee docs/IPFS.md.`);
  }

  // Every key is resolved under its VITE_, bare and NEXT_PUBLIC_ spellings
  // (src/config/envKeys.ts), so OFE's env file still works for the keys the two
  // apps share. The required keys are the venue's: it is the only backend.
  const missing = findMissingRequired(env);
  if (missing.length) {
    throw new Error(
      `Missing required env: ${missing.join(", ")}\n` +
        "Copy .env.example to .env: its VENUE_* values are the private testnet's."
    );
  }
  const unknown = findUnknownKeys(env);
  if (unknown.length) {
    // Not fatal: OFE's file carries build-only settings (SENTRY_*, NODE_HEAP_MB)
    // that never reach the browser. Printed so a typo is visible, not silent.
    console.info(`[env] ${unknown.length} key(s) present but not injected: ${unknown.join(", ")}`);
  }

  // Same-origin routes for the chart's datafeed, the faucet and the venue's
  // gateway (/v1, WebSocket upgrades included). Their secrets and upstreams are
  // read inside src/config/datafeedProxy.ts and handed to the dev server, a
  // Node process - never to `define`, so they cannot reach the bundle.
  // Production does the same in nginx.
  const proxy = ipfs ? undefined : devProxies(env);

  return {
    envPrefix: [],
    base: ipfs ? "./" : "/",
    plugins: [
      // Injects title, description and share metadata from src/config/brand.ts.
      brandHtml({ ipfs }),
      {
        name: "check-browser-output",
        apply: "build",
        enforce: "post",
        writeBundle: {
          order: "post",
          sequential: true,
          handler({ dir }, bundle) {
            if (!dir) throw new Error("Missing browser output directory.");
            const htmlEntries = Object.keys(bundle).filter(name => name.endsWith(".html"));
            checkBrowserOutput(dir, env, htmlEntries);
          },
        },
      },
      react(),
      // @polkadot/* expect Node globals in the browser.
      nodePolyfills({
        globals: { Buffer: true, global: true, process: true },
        protocolImports: true,
      }),
    ],
    // Every injected value comes from the allowlist - a key that is not
    // declared there is not injected, so reading it yields undefined rather
    // than a silently empty string.
    define: buildDefines(env),
    resolve: {
      // Array form (ordered, first match wins) so the regex CJS pins can sit alongside
      // the string aliases.
      alias: [
        // Shim Next.js navigation (the only Next coupling inside core).
        { find: "next/navigation", replacement: path.resolve(__dirname, "src/shims/next-navigation.tsx") },
        // Pin broken-ESM @aksumite packages to their CJS build (see FORCE_CJS above).
        ...cjsPins,
        // Vite 5 caches a package entry without the import/require condition.
        // The first wallet or chain module to load could select a different
        // emitter wrapper. Keep each consumer's installed version.
        ...(ipfs ? [{
          find: /^eventemitter3$/,
          replacement: "eventemitter3",
          customResolver(source: string, importer: string | undefined) {
            return require.resolve(source, { paths: [importer ? path.dirname(importer.replace(/^\0/, "")) : __dirname] });
          },
        }] : []),
        // Vendored core/format. Directory aliases (not index.ts) so EVERY subpath -
        // e.g. @orderbook/core/utils/orderbookService, @orderbook/core/API - resolves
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
        "react", "react-dom",
        "@tanstack/react-query",
        "@aksumite/react-providers",
        "@aksumite/local-wallets", "@aksumite/utils", "@aksumite/numericals",
        "@polkadot/api", "@polkadot/types", "@polkadot/util", "@polkadot/util-crypto",
        "@polkadot/keyring", "@polkadot/extension-dapp", "@polkadot/extension-inject",
        "@polkadot/ui-keyring",
        "bignumber.js", "date-fns", "file-saver",
      ],
    },
    server: {
      port: 3000,
      proxy,
      // Everything is now inside this app; no need to allow sibling-repo paths.
      fs: { allow: [__dirname] },
    },
    // `vite preview` serves the production build locally; without the same
    // route the chart works in dev and fails in preview, which reads as a
    // build bug.
    preview: { proxy },
    optimizeDeps: {
      // core is TS source imported from outside root; pre-bundle its (mostly CJS) deps so
      // the dep scanner doesn't miss them and esbuild can interop-wrap them.
      include: [
        "@polkadot/api", "@polkadot/util", "@polkadot/util-crypto", "@polkadot/keyring",
        "@polkadot/extension-dapp", "@polkadot/extension-inject", "@polkadot/ui-keyring",
        "@polkadot/types",
        "@aksumite/react-providers",
        "@aksumite/local-wallets", "@aksumite/utils", "@aksumite/numericals",
        // assets ships no root entry - only pre-bundle the subpath core actually uses.
        "@polkadot-cloud/assets/extensions",
        "bignumber.js", "date-fns", "file-saver",
        "@tanstack/react-query",
      ],
      esbuildOptions: { target: "es2020" },
    },
    build: {
      target: "es2020",
      sourcemap: false,
      // Auto-detecting conditional CommonJS requires depends on module load order.
      // Two isolated builds used different wrappers in the lazy bridge chunk.
      commonjsOptions: { transformMixedEsModules: true, ...(ipfs ? { strictRequires: true } : {}) },
      // local-wallets 1.0.0 constructs its unused Drive singleton at import.
      // These three constructors only assign fields. The SDK opens Drive in
      // separate methods. Allow Rollup to discard the unreferenced instance.
      rollupOptions: { treeshake: { manualPureFunctions: ["GoogleDriveStorage", "GoogleDriveApi", "GoogleOauth"] } },
    },
  };
});
