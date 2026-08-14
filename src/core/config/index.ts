import { Features } from "./types";
import { envFlag, envList, envValue } from "./runtime";

import { DefaultConfig } from ".";
export * from "./types";
export * from "./runtime";

/**
 * The data layer's configuration.
 *
 * EVERY ENVIRONMENT-DERIVED FIELD IS A GETTER, and that is load-bearing rather
 * than stylistic. These were plain properties reading `process.env` at MODULE
 * SCOPE, so they were evaluated the instant anything imported this file - which
 * happens during the import graph, before the app has had a chance to configure
 * anything. A getter defers the read to the moment of use, which is what lets
 * configuration be injected at startup instead of substituted at build time.
 *
 * The consequence worth knowing: `defaultConfig.polkadexChain` is now a
 * function call. Do not destructure this object at module scope and expect
 * later changes to show up - read through it.
 */
export const defaultConfig: DefaultConfig = {
  get polkadexFeature() {
    return envValue("POLKADEX_FEATURE") || undefined;
  },
  // Single endpoint, from the environment.
  //
  // Two hardcoded "backup chain" entries lived here:
  //   wss://polkadex.public.curie.radiumblock.co/ws
  //   wss://polkadex.api.onfinality.io/public-ws
  // Both are decommissioned and produced a steady stream of
  // "1006:: Abnormal Closure" in the console.
  //
  // They were worse than merely dead. @polkadot/api treats an array as a
  // rotation list and moves to the next entry on disconnect, and both of these
  // are MAINNET nodes - so on a testnet deployment a dropped testnet
  // connection would silently fail over to Polkadex mainnet. Different genesis
  // hash, different assets, and the UI would be talking to the wrong network
  // with no visible signal. A failed connection is much safer than a
  // successful connection to the wrong chain.
  //
  // Any real fallback must come from POLKADEX_CHAIN itself (comma-separated),
  // so it can never be a different network than the deployment intends.
  get polkadexChain() {
    return envList("POLKADEX_CHAIN");
  },
  get gaTrackerKey() {
    return envValue("GA_MEASUREMENT_ID");
  },
  // Must stay identical to apps/hestia/src/config/index.ts. This read
  // "DOTUSDT" while hestia read "PDEXCUSDT", so with LANDING_PAGE unset the app
  // redirected to one pair while getMarketUrl built links to another.
  get landingPageMarket() {
    return envValue("LANDING_PAGE");
  },
  incrementalOrderBook: false,
  orderBookSideLimit: 25,
  defaultStorageLimit: 100,
  defaultTradingViewInterval: 5,
  sessionCheckInterval: 15000,
  balancesFetchInterval: 3000,
  minutesUntilAutoLogout: 120,
  alertDisplayTime: 5000,
  msPricesUpdates: 1000,
  get maintenanceMode() {
    return envFlag("MAINTENACE_MODE");
  },
  get enableLmp() {
    return envFlag("ENABLE_LMP");
  },
  get isBridgeEnabled() {
    return envFlag("IS_BRIDGE_ENABLED", true);
  },
  // /balances is gone; both balances now live on /wallet.
  availableRoutes: ["/trading", "/wallet", "/wallet/transfer"],
  get underMaintenance() {
    return envList("UNDER_MAINTENACE");
  },
  get mainUrl() {
    return envValue("MAIN_URL");
  },
  get blockedAssets() {
    return envList("BLOCKED_ASSETS");
  },
  get subscanApi() {
    return envValue("SUBSCAN_API");
  },
  get subqueryUrl() {
    return envValue("SUBQUERY_URL");
  },
  get googleApiKey() {
    return envValue("GOOGLE_API_KEY");
  },
  get googleClientId() {
    return envValue("GOOGLE_CLIENT_ID");
  },
  get disabledFeatures() {
    return envList("DISABLED_FEATURES", [
      "payWithAnotherFee",
    ]) as Array<Features>;
  },
};

/**
 * Third-party endpoints that used to be hardcoded inside helpers.
 *
 * `subscan.ts` and `indexer.ts` each carried a literal hostname at the call
 * site - including a `polkadex.ee` one as a fallback. Rule 6 exists because the
 * mainnet cutover has to be a config change rather than surgery, and a hostname
 * buried in a helper is a place someone has to FIND on cutover day. These are
 * still defaults, but they are defaults in one place that the guard can see.
 */
export const subscanTransfersUrl = (): string =>
  envValue("SUBSCAN_API", "https://polkadex.webapi.subscan.io");

export const subqueryIndexerUrl = (): string =>
  envValue("SUBQUERY_URL", "https://sq-indexer.polkadex.ee");
