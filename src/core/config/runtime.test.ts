import {
  RUNTIME_DEFAULTS,
  envFlag,
  envList,
  envValue,
  isRuntimeConfigInitialised,
  resetRuntimeConfig,
  setRuntimeConfig,
} from "./runtime";

/*
 * Ground truth: core used to read process.env, substituted at BUILD time. The
 * store replaces that, so the invariants worth asserting are the ones that
 * decide whether a misconfigured deployment fails loudly, silently, or not at
 * all. Each case below has a failure mode that shipped somewhere once.
 */

beforeEach(() => resetRuntimeConfig());

describe("defaults", () => {
  it("serves defaults before anything is injected", () => {
    // Core modules are imported during the import graph, potentially before the
    // entry file runs. Reading then must not explode or return undefined.
    expect(isRuntimeConfigInitialised()).toBe(false);
    expect(envValue("MAIN_URL")).toBe("/trading");
    expect(envValue("LANDING_PAGE")).toBe("WETHUSDT");
  });

  it("reports an unknown key as empty, not undefined", () => {
    expect(envValue("NOT_A_KEY")).toBe("");
  });

  it("honours an explicit fallback over the empty string", () => {
    expect(envValue("NOT_A_KEY", "fallback")).toBe("fallback");
  });
});

describe("injection", () => {
  it("overrides a default", () => {
    setRuntimeConfig({ MAIN_URL: "/markets" });
    expect(envValue("MAIN_URL")).toBe("/markets");
    expect(isRuntimeConfigInitialised()).toBe(true);
  });

  it("an EMPTY value does not overwrite a default", () => {
    // `LANDING_PAGE=` in an env file means "left blank", not "use the empty
    // string". Treating it as set is how a documented default silently stops
    // applying - and a blank landing page is a redirect to nowhere.
    setRuntimeConfig({ LANDING_PAGE: "" });
    expect(envValue("LANDING_PAGE")).toBe("WETHUSDT");
  });

  it("an undefined value does not overwrite a default", () => {
    setRuntimeConfig({ LANDING_PAGE: undefined });
    expect(envValue("LANDING_PAGE")).toBe("WETHUSDT");
  });

  it("a second injection replaces the first rather than merging", () => {
    setRuntimeConfig({ MAIN_URL: "/a", GRAPHQL_URL: "https://one" });
    setRuntimeConfig({ MAIN_URL: "/b" });
    expect(envValue("MAIN_URL")).toBe("/b");
    // Not carried over: a stale endpoint surviving a reconfiguration is worse
    // than an empty one, because it points at the previous environment.
    expect(envValue("GRAPHQL_URL")).toBe("");
  });

  it("does not mutate RUNTIME_DEFAULTS", () => {
    setRuntimeConfig({ MAIN_URL: "/mutated" });
    expect(RUNTIME_DEFAULTS.MAIN_URL).toBe("/trading");
  });
});

describe("envFlag", () => {
  it("is true only for the exact string 'true'", () => {
    setRuntimeConfig({ A: "true", B: "TRUE", C: "1", D: "yes" });
    expect(envFlag("A")).toBe(true);
    // Deliberately strict. "TRUE" and "1" look enabled to a human, and a flag
    // that guesses is a flag whose value you cannot read off the env file.
    expect(envFlag("B")).toBe(false);
    expect(envFlag("C")).toBe(false);
    expect(envFlag("D")).toBe(false);
  });

  it("uses the unset default when the key is absent or blank", () => {
    // IS_BRIDGE_ENABLED defaults ON: the old code was `!== "false"`, so absence
    // meant enabled. Getting this backwards would silently disable the bridge.
    expect(envFlag("IS_BRIDGE_ENABLED", true)).toBe(true);
    setRuntimeConfig({ IS_BRIDGE_ENABLED: "" });
    expect(envFlag("IS_BRIDGE_ENABLED", true)).toBe(true);
    setRuntimeConfig({ IS_BRIDGE_ENABLED: "false" });
    expect(envFlag("IS_BRIDGE_ENABLED", true)).toBe(false);
  });
});

describe("envList", () => {
  it("splits, trims and drops empties", () => {
    setRuntimeConfig({ POLKADEX_CHAIN: " wss://a , , wss://b ," });
    // A phantom empty entry here is a connection attempt to "" - and in a
    // failover list @polkadot/api would treat it as a rotation target.
    expect(envList("POLKADEX_CHAIN")).toEqual(["wss://a", "wss://b"]);
  });

  it("returns the fallback for an unset key", () => {
    expect(envList("DISABLED_FEATURES", ["payWithAnotherFee"])).toEqual([
      "payWithAnotherFee",
    ]);
  });

  it("returns the fallback when the value is only separators", () => {
    setRuntimeConfig({ DISABLED_FEATURES: " , , " });
    expect(envList("DISABLED_FEATURES", ["payWithAnotherFee"])).toEqual([
      "payWithAnotherFee",
    ]);
  });

  it("returns an empty array, not [''], for a blank value with no fallback", () => {
    setRuntimeConfig({ BLOCKED_ASSETS: "" });
    expect(envList("BLOCKED_ASSETS")).toEqual([]);
  });
});
