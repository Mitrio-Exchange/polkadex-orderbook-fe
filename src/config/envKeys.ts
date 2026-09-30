/**
 * The env allowlist, and the rule for finding a value.
 *
 * WHY THIS EXISTS
 * MM runs on the same backend as OFE, with the same keys - it is a rebrand, not
 * a new system. The consequence worth designing for is that OFE's env reference
 * file (`~/Projects/Polkadex/orderbook-fe.env.testnet`, 68 keys) should be
 * usable by MM VERBATIM. Two apps maintaining two spellings of the same
 * settings is how a bridge contract address ends up correct in one and stale in
 * the other, and nobody notices until a transfer goes to the wrong place.
 *
 * The obstacle is that three naming conventions meet here:
 *
 *   1. the vendored core reads bare `process.env.GRAPHQL_URL` (in OFE, Next's
 *      `env:` block maps these in at build time)
 *   2. OFE's env file spells the browser-exposed half `NEXT_PUBLIC_*`
 *   3. MM's own app layer reads Vite's `import.meta.env.VITE_*`
 *
 * So every key is looked up under all three spellings, in a fixed order, and
 * the canonical name in this file is the bare one. Adding a key means adding it
 * HERE; vite.config.ts builds its `define` map from these lists, so a key that
 * is not declared is not injected, and reading it in code yields undefined
 * rather than a silently empty string.
 *
 * This module is import-free on purpose: vite.config.ts consumes it at config
 * time and the tests consume it directly.
 */

export type EnvSource = Record<string, string | undefined>;

export type EnvKey = {
  /** Canonical (bare) name. This is what the code reads. */
  name: string;
  /** Value used when nothing is set. `undefined` means the key is required. */
  fallback?: string;
  /** Why it exists, for the person who has to fill the env file in. */
  note?: string;
};

/**
 * Keys the VENDORED CORE reads as `process.env.<name>`.
 *
 * Never rename these: they are read inside `src/core`, which is a mechanical
 * copy of OFE and must not be hand-edited.
 */
export const CORE_ENV_KEYS: EnvKey[] = [
  { name: "GRAPHQL_URL", note: "Rust GraphQL server. Required - no useful fallback exists." },
  { name: "GRAPHQL_WS_URL", fallback: "", note: "Derived from GRAPHQL_URL when empty." },
  { name: "POLKADEX_CHAIN", note: "Substrate RPC endpoint. Required." },
  { name: "READ_ONLY_TOKEN", fallback: "" },
  { name: "SUBQUERY_URL", fallback: "" },
  { name: "SUBSCAN_API", fallback: "" },
  {
    name: "LANDING_PAGE",
    fallback: "PDEXUSDT",
    note:
      "Was DOTUSDT, a pair that does not exist on this deployment (learnings " +
      "1.8). This is now the ONLY place the landing market is written: the " +
      "/trading redirect and the Trade nav link both read it through " +
      "defaultConfig.landingPageMarket, which getMarketUrl already used. " +
      "Set it per environment; the fallback is a last resort, not the answer.",
  },
  { name: "MAIN_URL", fallback: "/trading" },
  { name: "MAINTENACE_MODE", fallback: "false", note: "Spelling is OFE's; kept for verbatim env compatibility." },
  { name: "UNDER_MAINTENACE", fallback: "" },
  { name: "ENABLE_LMP", fallback: "false" },
  { name: "IS_BRIDGE_ENABLED", fallback: "true" },
  { name: "BLOCKED_ASSETS", fallback: "" },
  { name: "DISABLED_FEATURES", fallback: "" },
  { name: "POLKADEX_FEATURE", fallback: "" },
  { name: "GOOGLE_API_KEY", fallback: "" },
  { name: "GOOGLE_CLIENT_ID", fallback: "" },
  { name: "GA_MEASUREMENT_ID", fallback: "" },
];

/**
 * Keys MM's own code reads as `import.meta.env.VITE_<name>`.
 *
 * In OFE's env file these are spelled `NEXT_PUBLIC_<name>`, which the lookup
 * order below resolves, so the same file feeds both apps.
 */
export const APP_ENV_KEYS: EnvKey[] = [
  {
    name: "PROJECT_ID",
    fallback: "",
    note:
      "Reown/WalletConnect. Empty disables bridge execution rather than throwing. " +
      "Read as VITE_PROJECT_ID; wagmi.ts once asked for VITE_WALLETCONNECT_PROJECT_ID, " +
      "a name nothing injects, and the bridge was in preview mode on every build. " +
      "envReads.test.ts now fails on any read of an undeclared key.",
  },
  { name: "SENTRY_DSN", fallback: "", note: "MM has its OWN Sentry project (AD-13). Empty means the SDK is never loaded, not that it silently no-ops." },
  { name: "SENTRY_ENVIRONMENT", fallback: "development", note: "mm-dev / mm-staging / mm-production. Unset, Sentry labels everything 'production' and the filter becomes useless." },
  { name: "SENTRY_TRACES_SAMPLE_RATE", fallback: "0.1" },
  { name: "SENTRY_REPLAY_SESSION_SAMPLE_RATE", fallback: "0" },
  { name: "POLKADEX_STATE_MACHINE", fallback: "" },
  { name: "BRIDGE_ISMP_HOST", fallback: "" },
  { name: "BRIDGE_INDEXER_URL", fallback: "" },
  { name: "BRIDGE_SEPOLIA_RPC_URL", fallback: "", note: "Comma-separated failover list. FREE endpoints first; keyed URLs only in the untracked deploy env file." },
  { name: "BRIDGE_DESTINATION_RPC_URL", fallback: "" },
  { name: "BRIDGE_MIN_PDEX", fallback: "" },
  { name: "BRIDGE_RELAYER_FEE", fallback: "" },
  { name: "BRIDGE_MAINNET_FEES", fallback: "" },
  {
    name: "SERVER_BASE_URL",
    fallback: "",
    note:
      "The price chart's datafeed gateway, same meaning as in OFE's env file. " +
      "The BROWSER NEVER CALLS IT: it asks /datafeed on its own origin, and vite's " +
      "proxy (dev) or nginx (production) forwards with X-Gateway-Secret added " +
      "server-side - see src/config/datafeedProxy.ts and deploy/nginx.conf.example. " +
      "In the bundle this only answers 'is there a chart here'. GATEWAY_SECRET is " +
      "deliberately NOT declared in this list: declaring it would inline it into " +
      "every build that copies OFE's env file. Empty shows an explanation instead " +
      "of a chart.",
  },
  {
    name: "ENABLE_FAUCET",
    fallback: "false",
    note:
      "Testnet only. MAINNET HAS NO FAUCET - that fact is what makes E12-S16 a " +
      "launch gate - so the default is off and a mainnet build that leaves it " +
      "off renders an explanation instead of a form that cannot work.",
  },
  {
    name: "FAUCET_URL",
    fallback: "",
    note:
      "Origin of the faucet service, OR a same-origin path that a reverse proxy " +
      "forwards to it. The second form is what keeps FAUCET_API_KEY off the " +
      "client; see .env.example. Empty disables the faucet regardless of " +
      "ENABLE_FAUCET, because a form pointed at this app's own origin returns " +
      "index.html with a 200 and fails as malformed JSON.",
  },
  {
    name: "FAUCET_API_KEY",
    fallback: "",
    note:
      "LEAVE THIS EMPTY unless you have decided otherwise. Declaring a key here " +
      "INLINES IT INTO THE PUBLIC BUNDLE - this app is a static SPA with no " +
      "server of its own, so there is nowhere else a header could be added. The " +
      "supported alternative is a reverse proxy that adds X-API-Key server-side, " +
      "which is why src/lib/faucet/api.ts sends the header only when a key is set.",
  },
  ...[
    "AAVE", "LINK", "UNI", "USDC", "USDT", "WBTC", "WETH", "WSTETH",
  ].flatMap((t) => [
    { name: `BRIDGE_${t}_ADDRESS`, fallback: "" },
    { name: `BRIDGE_${t}_HFT_ADDRESS`, fallback: "" },
  ]),
];

/**
 * Lookup order for a canonical key.
 *
 * VITE_ first so a developer can override one value locally without editing the
 * shared env file; then the bare name (the core's own spelling); then
 * NEXT_PUBLIC_ (OFE's file, used unchanged).
 */
export const candidatesFor = (name: string): string[] => [
  `VITE_${name}`,
  name,
  `NEXT_PUBLIC_${name}`,
];

/**
 * Resolve one key.
 *
 * An empty string counts as UNSET. That is deliberate and matches OFE's
 * `rate()` lesson: `GRAPHQL_WS_URL=` in an env file means "I left this blank",
 * not "I want the empty string", and treating it as a set value turns a
 * fallback into silence.
 */
export const resolveEnvValue = (
  env: EnvSource,
  key: EnvKey
): string | undefined => {
  for (const candidate of candidatesFor(key.name)) {
    const value = env[candidate];
    if (value !== undefined && value !== "") return value;
  }
  return key.fallback;
};

/** Keys with no value and no fallback. Non-empty means the build should stop. */
export const findMissingRequired = (env: EnvSource): string[] =>
  [...CORE_ENV_KEYS, ...APP_ENV_KEYS]
    .filter((k) => k.fallback === undefined && resolveEnvValue(env, k) === undefined)
    .map((k) => k.name);

/**
 * The `define` map for vite.config.ts.
 *
 * Values are JSON-stringified because `define` performs literal text
 * substitution: without it, a URL would be spliced into the bundle as a bare
 * identifier and fail at parse time.
 */
export const buildDefines = (env: EnvSource): Record<string, string> => {
  const out: Record<string, string> = {};
  // ONE namespace now, for both lists.
  //
  // Core keys used to be emitted as `process.env.X` because core read them that
  // way. E10-S1 removed those reads: core takes its configuration from the
  // runtime store, which the entry file fills from `import.meta.env.VITE_*`. So
  // every declared key is injected under the same prefix, and `process.env`
  // appears nowhere in the bundle.
  for (const key of [...CORE_ENV_KEYS, ...APP_ENV_KEYS]) {
    out[`import.meta.env.VITE_${key.name}`] = JSON.stringify(
      resolveEnvValue(env, key) ?? ""
    );
  }

  // AND the whole map as ONE constant.
  //
  // This exists because of a defect: the entry file built the runtime store
  // with `Object.entries(import.meta.env)`, which returned almost nothing. Vite
  // only auto-populates `import.meta.env` from VITE_-prefixed variables in the
  // .env file, and MM's .env uses bare names by design (AD-13). The per-key
  // defines above do not help either: `define` is TEXTUAL replacement of the
  // literal expression `import.meta.env.VITE_X`, and a dynamic
  // `Object.entries(...)` lookup contains no such literal to replace.
  //
  // Result: the store fell back to defaults, GRAPHQL_URL was empty, and the app
  // rendered its whole shell with no data - a scaffolding-only page that looked
  // like a backend problem.
  //
  // A single constant is a literal the define map CAN replace, so the entry
  // file gets the resolved map with no dynamic lookup anywhere.
  out["__MM_RUNTIME_CONFIG__"] = JSON.stringify(buildRuntimeConfig(env));

  return out;
};

/** The resolved configuration, keyed by canonical name. */
export const buildRuntimeConfig = (
  env: EnvSource
): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const key of [...CORE_ENV_KEYS, ...APP_ENV_KEYS]) {
    out[key.name] = resolveEnvValue(env, key) ?? "";
  }
  return out;
};

/**
 * Keys with no usable value after resolution.
 *
 * `findMissingRequired` runs at BUILD time against the env file. This runs at
 * RUNTIME against what actually reached the bundle, which is a different
 * question - the defect above passed the build check and still shipped an empty
 * config.
 */
export const findEmptyRequired = (
  config: Record<string, string | undefined>
): string[] =>
  [...CORE_ENV_KEYS, ...APP_ENV_KEYS]
    .filter((k) => k.fallback === undefined && !config[k.name])
    .map((k) => k.name);

/**
 * Keys present in the env file that no declared key would ever read.
 *
 * Not an error - OFE's file legitimately carries build-only settings such as
 * SENTRY_*, NODE_HEAP_MB and TURBO_CONCURRENCY that never reach the browser.
 * Reported so that a typo like GRAPHQL_UR is visible rather than silent.
 */
export const findUnknownKeys = (env: EnvSource): string[] => {
  const known = new Set(
    [...CORE_ENV_KEYS, ...APP_ENV_KEYS].flatMap((k) => candidatesFor(k.name))
  );
  return Object.keys(env).filter((k) => !known.has(k)).sort();
};
