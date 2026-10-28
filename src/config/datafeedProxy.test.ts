import { describe, it, expect } from "vitest";

import { buildDefines, buildRuntimeConfig, findUnknownKeys } from "./envKeys";
import {
  datafeedProxy,
  faucetProxy,
  devProxies,
  venueGatewayProxy,
  DATAFEED_PATH,
  FAUCET_PATH,
  VENUE_PATH,
} from "./datafeedProxy";

/*
 * The first test here is the one this file exists for. Everything else is
 * plumbing; that one is "a secret does not ship to every visitor".
 */

const SECRET = "gw-secret-value-that-must-not-ship-7f3a";
const env = {
  SERVER_BASE_URL: "https://feed.example",
  GATEWAY_SECRET: SECRET,
};

describe("the gateway secret stays on the server", () => {
  it("never appears in the bundle's define map or runtime config", () => {
    /*
      THE PROPERTY THAT MATTERS. `define` is textual substitution into the
      shipped JavaScript. If GATEWAY_SECRET were ever added to the env
      allowlist - an easy, well-meaning edit, since OFE's env file has it - it
      would be inlined into every build. This fails on that edit.
    */
    const bundled = JSON.stringify(buildDefines(env)) + JSON.stringify(buildRuntimeConfig(env));
    expect(bundled).not.toContain(SECRET);
  });

  it("does ship the gateway URL, which is not a secret", () => {
    // Only so the app can tell whether a chart exists on this deployment.
    expect(buildDefines(env)["import.meta.env.VITE_SERVER_BASE_URL"]).toBe(
      JSON.stringify("https://feed.example")
    );
  });

  it("hands the secret to the dev proxy instead, as a request header", () => {
    expect(datafeedProxy(env)?.headers).toEqual({ "X-Gateway-Secret": SECRET });
  });

  it("finds the secret under every spelling the env allowlist accepts", () => {
    // OFE's file spells it NEXT_PUBLIC_; the proxy should work with it unchanged.
    for (const key of ["GATEWAY_SECRET", "NEXT_PUBLIC_GATEWAY_SECRET", "VITE_GATEWAY_SECRET"]) {
      const p = datafeedProxy({ SERVER_BASE_URL: "https://feed.example", [key]: SECRET });
      expect(p?.headers?.["X-Gateway-Secret"]).toBe(SECRET);
    }
  });

  it("sends no header rather than an empty one when there is no secret", () => {
    // An empty credential and a missing one fail differently at some gateways,
    // and the error would then name authentication instead of configuration.
    expect(datafeedProxy({ SERVER_BASE_URL: "https://feed.example" })?.headers).toBeUndefined();
    expect(datafeedProxy({ SERVER_BASE_URL: "https://feed.example", GATEWAY_SECRET: "" })?.headers).toBeUndefined();
  });
});

describe("datafeedProxy", () => {
  it("targets the configured gateway, without a trailing slash", () => {
    expect(datafeedProxy({ SERVER_BASE_URL: "https://feed.example/" })?.target).toBe("https://feed.example");
  });

  it("strips its own prefix so the gateway sees its real path", () => {
    const p = datafeedProxy(env)!;
    expect(p.rewrite(`${DATAFEED_PATH}/gateway/history?symbol=WETH`)).toBe("/gateway/history?symbol=WETH");
    // Only a leading match: a path merely containing the word is untouched.
    expect(p.rewrite("/x/datafeed/y")).toBe("/x/datafeed/y");
  });

  it("is absent when no gateway is configured, so dev fails as 'no chart' not as a proxy error", () => {
    expect(datafeedProxy({})).toBeNull();
    expect(datafeedProxy({ SERVER_BASE_URL: "" })).toBeNull();
  });

  it("uses a path that cannot collide with an app route", () => {
    // A route at /datafeed would be swallowed by the proxy in dev and by
    // nginx in production.
    expect(DATAFEED_PATH).toBe("/datafeed");
  });
});

describe("the faucet key stays on the server too", () => {
  const KEY = "faucet-key-that-must-not-ship-19bd";
  const fenv = { FAUCET_URL: "https://faucet.example", FAUCET_API_KEY: KEY, ENABLE_FAUCET: "true" };

  it("never appears in the bundle's define map or runtime config", () => {
    // OFE ships it as NEXT_PUBLIC_FAUCET_API_KEY. Declaring it here, an easy
    // well-meaning edit, would do the same - and fails this test.
    const bundled = JSON.stringify(buildDefines(fenv)) + JSON.stringify(buildRuntimeConfig(fenv));
    expect(bundled).not.toContain(KEY);
  });

  it("goes to the dev proxy as X-API-Key instead", () => {
    expect(faucetProxy(fenv)?.headers).toEqual({ "X-API-Key": KEY });
    expect(faucetProxy(fenv)?.rewrite(`${FAUCET_PATH}/api/drip`)).toBe("/api/drip");
  });

  it("finds the key under OFE's spelling as well", () => {
    const p = faucetProxy({ FAUCET_URL: "https://faucet.example", NEXT_PUBLIC_FAUCET_API_KEY: KEY });
    expect(p?.headers?.["X-API-Key"]).toBe(KEY);
  });
});

describe("the venue's gateway on the page's own origin, for local work (venue api.md §1)", () => {
  const venv = { VENUE_GATEWAY_UPSTREAM: "http://127.0.0.1:8081/" };

  it("forwards /v1, WebSocket upgrades included, to the upstream with the path as it is", () => {
    const proxy = venueGatewayProxy(venv);
    expect(proxy).toMatchObject({ target: "http://127.0.0.1:8081", changeOrigin: true, ws: true });
    expect(proxy?.rewrite("/v1/ws/orders")).toBe("/v1/ws/orders");
    expect(proxy?.headers).toBeUndefined();
    const proxies = devProxies(venv);
    expect(Object.keys(proxies ?? {})).toEqual([VENUE_PATH]);
    expect(proxies?.[VENUE_PATH]).toMatchObject({ target: "http://127.0.0.1:8081", changeOrigin: true, ws: true });
    expect(VENUE_PATH).toBe("/v1");
  });

  it("is absent without an upstream, as for an IPFS build, and is a setting of the Node process only", () => {
    expect(venueGatewayProxy({})).toBeNull();
    // Not declared, so never injected into the bundle.
    expect(findUnknownKeys(venv)).toEqual(["VENUE_GATEWAY_UPSTREAM"]);
    expect(JSON.stringify(buildDefines(venv))).not.toContain("8081");
  });
});

describe("devProxies", () => {
  it("serves both routes when both upstreams are configured", () => {
    const all = devProxies({ SERVER_BASE_URL: "https://feed.example", FAUCET_URL: "https://faucet.example" });
    expect(Object.keys(all ?? {}).sort()).toEqual([DATAFEED_PATH, FAUCET_PATH].sort());
  });

  it("serves only what is configured, and nothing at all when nothing is", () => {
    expect(Object.keys(devProxies({ SERVER_BASE_URL: "https://feed.example" }) ?? {})).toEqual([DATAFEED_PATH]);
    expect(devProxies({})).toBeUndefined();
  });

  it("uses paths that cannot collide with each other or an app route", () => {
    expect(new Set([DATAFEED_PATH, FAUCET_PATH, VENUE_PATH]).size).toBe(3);
    expect(FAUCET_PATH).toBe("/faucet-api");
  });
});
