/**
 * The runtime configuration store the data layer reads from.
 *
 * WHY THIS EXISTS (E10-S1)
 * Core used to read `process.env.X` in 21 places. There is no `process` in a
 * browser: those reads only worked because `vite.config.ts` textually
 * substituted each one at BUILD time, via a `define` entry that had to be added
 * by hand for every key. Three consequences, all of which bit somebody:
 *
 *   1. Adding a key to core silently did nothing until the Vite config was
 *      edited too, and the failure mode was `undefined` spliced into the bundle.
 *   2. Values were frozen at build time, so changing configuration meant a
 *      REBUILD, not a restart. That cost hours on OFE more than once.
 *   3. The bridge registry is about to add many more keys. Every one added
 *      first would have to be undone here.
 *
 * Now core reads from this store, and the app fills it once at startup from
 * `src/config/envKeys.ts`. `process.env` does not appear in `src/core` at all,
 * which `scripts/check-hardcoded-network.sh`'s sibling check can enforce.
 *
 * DESIGN NOTE - WHY A MUTABLE STORE RATHER THAN A PARAMETER
 * Passing config down would be cleaner in the abstract, but core exposes
 * module-scope constants (`defaultConfig`) that hundreds of call sites read as
 * properties. Threading a parameter through all of them is a large, untested
 * diff for no behavioural gain. Instead the consumers become lazy getters over
 * this store, so no call site changes and nothing is read until it is used.
 *
 * Import-free on purpose, so it can be unit-tested without pulling in the app.
 */

export type RuntimeConfig = Record<string, string | undefined>;

/**
 * Defaults are the values core previously had inline.
 *
 * Kept here rather than at the read sites so that "what happens with nothing
 * configured" is answerable by reading one object.
 */
export const RUNTIME_DEFAULTS: RuntimeConfig = {
  GA_MEASUREMENT_ID: "G-PWZK8JEFLX",
  LANDING_PAGE: "WETHUSDT",
  MAIN_URL: "/trading",
  IS_BRIDGE_ENABLED: "true",
  MAINTENACE_MODE: "false",
  ENABLE_LMP: "false",
  SUBQUERY_URL:
    "https://api.subquery.network/sq/Polkadex-Substrate/polkadex-mainnet",
  READ_ONLY_TOKEN: "READ_ONLY",
};

let store: RuntimeConfig = { ...RUNTIME_DEFAULTS };
let initialised = false;

/**
 * Fill the store. Called once, at startup, before the app renders.
 *
 * Values that are empty or undefined do NOT overwrite a default. Same rule as
 * the env layer: `LANDING_PAGE=` in a file means "left blank", not "use the
 * empty string", and treating it as set is how a documented default silently
 * stops applying.
 */
export const setRuntimeConfig = (config: RuntimeConfig): void => {
  const next: RuntimeConfig = { ...RUNTIME_DEFAULTS };
  for (const [key, value] of Object.entries(config)) {
    if (value !== undefined && value !== "") next[key] = value;
  }
  store = next;
  initialised = true;
};

/** Test seam. Restores the pristine defaults. */
export const resetRuntimeConfig = (): void => {
  store = { ...RUNTIME_DEFAULTS };
  initialised = false;
};

export const isRuntimeConfigInitialised = (): boolean => initialised;

/**
 * Read one key.
 *
 * Returns the default when unset rather than throwing: a missing optional
 * setting must not take the app down, and the REQUIRED ones are already gated
 * at build time by `findMissingRequired` in the env layer. Two checks for the
 * same thing in different places is how they disagree.
 */
export const envValue = (key: string, fallback = ""): string =>
  store[key] ?? fallback;

export const envFlag = (key: string, whenUnset = false): boolean => {
  const raw = store[key];
  if (raw === undefined || raw === "") return whenUnset;
  return raw === "true";
};

/**
 * Comma-separated list.
 *
 * Trims and drops empties, because `"a, ,b"` and a trailing comma are both
 * things a human writes in an env file, and neither should produce a phantom
 * entry - a blank RPC url in a failover list is a connection attempt to "".
 */
export const envList = (key: string, fallback: string[] = []): string[] => {
  const raw = store[key];
  if (raw === undefined || raw === "") return fallback;
  const parts = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length ? parts : fallback;
};
