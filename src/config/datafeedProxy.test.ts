import { describe, it, expect } from "vitest";

import { buildDefines, buildRuntimeConfig } from "./envKeys";
import { datafeedProxy, DATAFEED_PATH } from "./datafeedProxy";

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
