import {
  APP_ENV_KEYS,
  CORE_ENV_KEYS,
  buildDefines,
  buildRuntimeConfig,
  findEmptyRequired,
  candidatesFor,
  findMissingRequired,
  findUnknownKeys,
  resolveEnvValue,
} from "./envKeys";

/*
 * Ground truth: a key resolves under its VITE_, bare and NEXT_PUBLIC_ spellings,
 * so OFE's env reference file still works here UNCHANGED for the keys the two
 * apps share, and the venue's keys are the required ones. The invariants below
 * are what make that true, and each one has a failure mode that would otherwise
 * be silent.
 */

const key = (name: string, fallback?: string) => ({ name, fallback });

describe("lookup order", () => {
  it("prefers a local VITE_ override over the shared file", () => {
    const env = { VITE_VENUE_GATEWAY_URL: "http://local", VENUE_GATEWAY_URL: "http://shared" };
    expect(resolveEnvValue(env, key("VENUE_GATEWAY_URL"))).toBe("http://local");
  });

  it("reads OFE's NEXT_PUBLIC_ spelling - the whole point of the exercise", () => {
    const env = { NEXT_PUBLIC_BRIDGE_USDC_ADDRESS: "0xabc" };
    expect(resolveEnvValue(env, key("BRIDGE_USDC_ADDRESS"))).toBe("0xabc");
  });

  it("prefers the bare name over NEXT_PUBLIC_ when both are set", () => {
    const env = { VENUE_RPC_URL: "wss://bare", NEXT_PUBLIC_VENUE_RPC_URL: "wss://next" };
    expect(resolveEnvValue(env, key("VENUE_RPC_URL"))).toBe("wss://bare");
  });
});

describe("empty means unset", () => {
  it("falls through an empty value to the next candidate", () => {
    const env = { VITE_SUBQUERY_URL: "", SUBQUERY_URL: "https://real" };
    expect(resolveEnvValue(env, key("SUBQUERY_URL", ""))).toBe("https://real");
  });

  it("falls back rather than yielding an empty string", () => {
    // `VENUE_GATEWAY_WS_URL=` in a file means "left blank", not "use empty string".
    // Treating it as set is how a documented fallback silently stops applying.
    expect(resolveEnvValue({ VENUE_GATEWAY_WS_URL: "" }, key("VENUE_GATEWAY_WS_URL", "derived"))).toBe(
      "derived"
    );
  });
});

// The venue is the app's only backend, so its keys are the required ones.
const VENUE = {
  VENUE_GATEWAY_URL: "https://venue.example",
  VENUE_RPC_URL: "wss://node.example",
  VENUE_GENESIS_HASH: `0x${"ab".repeat(32)}`,
  VENUE_ID: "0",
  VENUE_PALLET: "VenueSettlement",
};

describe("required keys", () => {
  it("names every required key that is missing, and only the venue's", () => {
    expect(findMissingRequired({})).toEqual(Object.keys(VENUE));
  });

  it("is satisfied by any accepted spelling", () => {
    const env = Object.fromEntries(Object.entries(VENUE).map(([k, v]) => [`NEXT_PUBLIC_${k}`, v]));
    expect(findMissingRequired(env)).toEqual([]);
  });

  it("does not treat a key with a fallback as required", () => {
    expect(findMissingRequired(VENUE)).toEqual([]);
  });

  it("no longer declares the old backend's keys", () => {
    const names = [...CORE_ENV_KEYS, ...APP_ENV_KEYS].map((k) => k.name);
    for (const old of ["GRAPHQL_URL", "GRAPHQL_WS_URL", "POLKADEX_CHAIN", "READ_ONLY_TOKEN", "GOOGLE_API_KEY", "GOOGLE_CLIENT_ID"]) {
      expect(names).not.toContain(old);
    }
  });
});

describe("buildDefines", () => {
  const env = {
    ...VENUE,
    NEXT_PUBLIC_BRIDGE_WETH_ADDRESS: "0xweth",
  };

  it("emits EVERY key under import.meta.env.VITE_, core included", () => {
    // Core keys were emitted as process.env.X until E10-S1 removed core's
    // process.env reads. If this regresses to two namespaces, core reads the
    // store and the store is fed from VITE_ - so the core half would be silently
    // empty, which is exactly the failure this asserts against.
    const d = buildDefines(env);
    expect(d["import.meta.env.VITE_VENUE_GATEWAY_URL"]).toBe('"https://venue.example"');
    expect(d["import.meta.env.VITE_BRIDGE_WETH_ADDRESS"]).toBe('"0xweth"');
    expect(d["process.env.VENUE_GATEWAY_URL"]).toBeUndefined();
  });

  it("JSON-encodes every value", () => {
    // define is literal text substitution: an unquoted URL becomes a bare
    // identifier in the bundle and fails at parse time.
    for (const value of Object.values(buildDefines(env))) {
      expect(() => JSON.parse(value)).not.toThrow();
    }
  });

  it("emits a define for every declared key, so nothing reads undefined by accident", () => {
    // Asserts the INTENT - every declared key has a define - rather than a
    // total count. The count version broke the moment __MM_RUNTIME_CONFIG__ was
    // added, which was a legitimate addition: it failed for arithmetic reasons
    // while the property it was protecting still held. A test that fails when
    // the code gets better is a test that teaches people to edit tests.
    const d = buildDefines(env);
    for (const key of [...CORE_ENV_KEYS, ...APP_ENV_KEYS]) {
      expect(d).toHaveProperty(`import.meta.env.VITE_${key.name}`);
    }
  });

  it("emits nothing beyond the declared keys and the aggregate", () => {
    // The other half of the intent: no stray defines. Kept separate so a
    // failure says WHICH property broke rather than just reporting two numbers.
    const declared = new Set(
      [...CORE_ENV_KEYS, ...APP_ENV_KEYS].map(
        (k) => `import.meta.env.VITE_${k.name}`
      )
    );
    const unexpected = Object.keys(buildDefines(env)).filter(
      (k) => k !== "__MM_RUNTIME_CONFIG__" && !declared.has(k)
    );
    expect(unexpected).toEqual([]);
  });

  it("never emits undefined for a key with a fallback", () => {
    const d = buildDefines({});
    expect(d["import.meta.env.VITE_MAIN_URL"]).toBe('"/trading"');
    expect(d["import.meta.env.VITE_IS_BRIDGE_ENABLED"]).toBe('"true"');
  });
});

describe("unknown keys", () => {
  it("ignores OFE's build-only settings, which never reach the browser", () => {
    const env = { SENTRY_ORG: "x", NODE_HEAP_MB: "4096", TURBO_CONCURRENCY: "2" };
    // They are reported as unknown (not an error), never injected.
    expect(findUnknownKeys(env)).toEqual(["NODE_HEAP_MB", "SENTRY_ORG", "TURBO_CONCURRENCY"]);
    expect(Object.keys(buildDefines(env))).not.toContain(
      "import.meta.env.VITE_SENTRY_ORG"
    );
  });

  it("surfaces a typo instead of swallowing it", () => {
    expect(findUnknownKeys({ VENUE_PALET: "oops" })).toContain("VENUE_PALET");
  });

  it("does not flag any of the three accepted spellings", () => {
    const env = {
      VITE_VENUE_PALLET: "a",
      VENUE_PALLET: "b",
      NEXT_PUBLIC_VENUE_PALLET: "c",
    };
    expect(findUnknownKeys(env)).toEqual([]);
  });
});

describe("key hygiene", () => {
  it("declares no duplicate canonical names", () => {
    const names = [...CORE_ENV_KEYS, ...APP_ENV_KEYS].map((k) => k.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("declares no key already carrying a prefix", () => {
    // A key named VITE_FOO or NEXT_PUBLIC_FOO would generate VITE_VITE_FOO.
    for (const k of [...CORE_ENV_KEYS, ...APP_ENV_KEYS]) {
      expect(k.name).not.toMatch(/^(VITE_|NEXT_PUBLIC_)/);
    }
  });

  it("generates exactly three candidates per key", () => {
    expect(candidatesFor("FOO")).toEqual(["VITE_FOO", "FOO", "NEXT_PUBLIC_FOO"]);
  });
});

describe("the aggregate define - regression guard", () => {
  /*
   * On 2026-08-07 the app rendered its whole shell with no data. The entry file
   * built the runtime store from `Object.entries(import.meta.env)`, which sees
   * almost nothing: Vite only auto-populates that object from VITE_-prefixed
   * variables, and MM's .env uses bare names. The per-key defines did not help,
   * because `define` replaces the LITERAL text `import.meta.env.VITE_X` and a
   * dynamic lookup contains no such literal.
   *
   * The store fell back to defaults, GRAPHQL_URL was empty, and it looked like a
   * backend outage. These assertions are what make that impossible to repeat.
   */
  const env = VENUE;

  it("emits the whole config as ONE constant the define map can replace", () => {
    const d = buildDefines(env);
    expect(d.__MM_RUNTIME_CONFIG__).toBeDefined();
    const parsed = JSON.parse(d.__MM_RUNTIME_CONFIG__);
    expect(parsed.VENUE_GATEWAY_URL).toBe("https://venue.example");
    expect(parsed.VENUE_RPC_URL).toBe("wss://node.example");
  });

  it("resolves every declared key, not just the ones that were set", () => {
    const cfg = buildRuntimeConfig(env);
    expect(Object.keys(cfg)).toHaveLength(
      CORE_ENV_KEYS.length + APP_ENV_KEYS.length
    );
  });

  it("reports a required key that is empty AT RUNTIME", () => {
    // findMissingRequired checks the env file at build time. This checks what
    // actually reached the bundle - a different question, and the one the
    // defect passed.
    expect(findEmptyRequired(buildRuntimeConfig({}))).toEqual(Object.keys(VENUE));
  });

  it("is satisfied when the config is complete", () => {
    expect(findEmptyRequired(buildRuntimeConfig(env))).toEqual([]);
  });
});

it("includes the public operations URLs in the runtime configuration",()=>{
  const values={STATUS_FEED_URL:"https://status.invalid/board.json",VENUE_FALLBACK_RPC_URL:"wss://second.invalid"};
  expect(buildRuntimeConfig(values)).toMatchObject(values);
});
