/**
 * The env allowlist, and the rule for finding a value.
 *
 * WHY THIS EXISTS
 * MM began as a rebrand of OFE and still shares most of its keys (the bridge,
 * the chart's datafeed, Sentry, the faucet). Its backend is now the venue, whose
 * VENUE_* keys are MM's own and the only required ones. The consequence worth
 * designing for is that OFE's env reference file
 * (`~/Projects/Polkadex/orderbook-fe.env.testnet`) should still be usable by MM
 * VERBATIM for the keys they share. Two apps maintaining two spellings of the
 * same settings is how a bridge contract address ends up correct in one and
 * stale in the other, and nobody notices until a transfer goes to the wrong
 * place.
 *
 * The obstacle is that three naming conventions meet here:
 *
 *   1. the vendored core reads bare `process.env.LANDING_PAGE` (in OFE, Next's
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

export const POLKADEX_CHAIN = {name: "Polkadex", ss58: 88, symbol: "PDEX", decimals: 12} as const;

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
 * Keys the data layer in `src/core` reads, through the runtime config store
 * (E10-S1 removed every `process.env` read there).
 *
 * The names are OFE's, and stay OFE's so that OFE's env file keeps working
 * verbatim. That is the only reason not to rename them. `src/core` itself is MM's
 * own code since the fork on 2026-08-07 (FORK.md) and is edited like any other
 * file; an earlier version of this comment said it must not be, and that stale
 * claim kept two store bugs unfixed for a fortnight.
 */
export const CORE_ENV_KEYS: EnvKey[] = [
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
  { name: "GA_MEASUREMENT_ID", fallback: "" },
];

/**
 * Keys MM's own code reads as `import.meta.env.VITE_<name>`.
 *
 * In OFE's env file these are spelled `NEXT_PUBLIC_<name>`, which the lookup
 * order below resolves, so the same file feeds both apps.
 */
export const APP_ENV_KEYS: EnvKey[] = [
  { name: "STATUS_FEED_URL", fallback: "" },
  { name: "VENUE_FALLBACK_RPC_URL", fallback: "" },
  { name: "NETWORK", fallback: "testnet" },
  { name: "RELEASE_STAGE", fallback: "", note: "\"beta\" presets lower device limits (#404). The release packager sets it from a tag such as v1.0.0-beta.1; leave it empty elsewhere." },
  { name: "CHAIN_NAME", fallback: POLKADEX_CHAIN.name },
  { name: "CHAIN_SS58", fallback: String(POLKADEX_CHAIN.ss58) },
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
  { name: "BRIDGE_ETHEREUM_USDT_CONTRACT", fallback: "", note: "Mainnet only: our contract on Ethereum that USDT is sent through. Empty keeps the mainnet bridge closed." },
  { name: "BRIDGE_ETHEREUM_RPC_URL", fallback: "", note: "Mainnet only, with the contract: comma-separated public https endpoints of Ethereum, tried in order." },
  { name: "BRIDGE_DESTINATION_RPC_URL", fallback: "" },
  { name: "BRIDGE_MIN_PDEX", fallback: "" },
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
      "The faucet service, same meaning as in OFE's env file. The BROWSER NEVER " +
      "CALLS IT: it asks /faucet-api on its own origin, and vite's proxy (dev) or " +
      "nginx (production) forwards with X-API-Key added server-side - see " +
      "src/config/datafeedProxy.ts. FAUCET_API_KEY is deliberately NOT declared " +
      "in this list: declaring it would inline it into the bundle, which is what " +
      "OFE does. Empty disables the faucet regardless of ENABLE_FAUCET.",
  },
  {
    name: "INDEXER_URL",
    fallback: "",
    note:
      "The SubQuery GraphQL endpoint History reads trades, past orders, deposits and " +
      "withdrawals from (docs/INDEXER.md). Read by src/config/indexer.ts. EMPTY MEANS NO " +
      "INDEXER, a supported state, not an error: History shows the gateway's recent window " +
      "and says so. An absolute http(s) URL, or a path on the page's own origin when a proxy " +
      "forwards it. A static (IPFS) build has no proxy, so it needs an absolute https URL.",
  },
  // The venue's own gateway and settlement chain, read by src/config/venue.ts for src/venue/. The
  // app has no other backend, so these are the required keys: a build without one stops and names
  // it, and src/venue/config.ts names one that is set but malformed.
  {
    name: "VENUE_GATEWAY_URL",
    note:
      "The venue gateway's HTTP base, without /v1. It answers a page on another origin only " +
      "when its gateway.cors_origins lists it, so a browser usually reaches it on its own " +
      "origin: \"/\" here, with /v1 forwarded to VENUE_GATEWAY_UPSTREAM by the dev and preview " +
      "servers (src/config/datafeedProxy.ts) or by nginx. A path is taken on the page's origin. " +
      "A build served from IPFS has no proxy: it sets the gateway's absolute https URL, and the " +
      "gateway sets cors_origins = [\"*\"] (venue ruling 75).",
  },
  {
    name: "VENUE_GATEWAY_WS_URL",
    fallback: "",
    note: "The gateway's WebSocket base. Empty derives it from VENUE_GATEWAY_URL.",
  },
  {
    name: "VENUE_RPC_URL",
    note: "The settlement chain's node, ws(s), for the settlement pallet's calls.",
  },
  {
    name: "VENUE_GENESIS_HASH",
    note:
      "The settled chain's genesis hash, bound into every signed request and session. " +
      "No default: a wrong one makes every signature invalid, and a session is refused " +
      "when the gateway names another.",
  },
  {
    name: "VENUE_ID",
    note: "The venue's VenueId on that chain, a u32, bound into every signature. No default.",
  },
  {
    name: "VENUE_PALLET",
    note: "The settlement pallet's instance name in the runtime metadata.",
  },
  // The dev chain's properties declare no token symbol or decimals, and polkadot.js then shows
  // "Unit" and 12, so these defaults keep the app and the wallet showing the same balance.
  {
    name: "VENUE_NATIVE_SYMBOL",
    fallback: "Unit",
    note: "The native token's display symbol. Set it on a chain that declares its own.",
  },
  {
    name: "VENUE_NATIVE_DECIMALS",
    fallback: "12",
    note: "The native token's decimals. Set it on a chain that declares its own.",
  },
  {
    name: "VENUE_SPONSORED_REGISTRATION",
    fallback: "false",
    note:
      "true offers sponsored registration: the wallet signs one authorisation and the gateway's " +
      "sponsor registers the account and its trading key (venue ruling 77). Off by default: " +
      "POST /v1/sponsor/register arrives in a later venue release, and until then it answers 404.",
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
 * `rate()` lesson: `VENUE_GATEWAY_WS_URL=` in an env file means "I left this blank",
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
 * Reported so that a typo like VENUE_PALET is visible rather than silent.
 */
export const findUnknownKeys = (env: EnvSource): string[] => {
  const known = new Set(
    [...CORE_ENV_KEYS, ...APP_ENV_KEYS].flatMap((k) => candidatesFor(k.name))
  );
  return Object.keys(env).filter((k) => !known.has(k)).sort();
};
