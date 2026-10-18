// @vitest-environment node
import { describe, expect, it } from "vitest";

import { APP_ENV_KEYS, findMissingRequired } from "@/config/envKeys";
import READER from "@/config/venue.ts?raw";

import { VENUE_KEYS, resolveVenueConfig } from "./config";

const TESTNET = {
  VENUE_GATEWAY_URL: "http://127.0.0.1:8081/",
  VENUE_RPC_URL: "ws://127.0.0.1:9944",
  VENUE_GENESIS_HASH: `0x${"AB".repeat(32)}`,
  VENUE_ID: "0",
  VENUE_PALLET: "VenueSettlement",
};

const problems = (env: Record<string, string>, origin?: string) => {
  const result = resolveVenueConfig(env, origin);
  return result.ok ? [] : result.problems;
};

describe("resolveVenueConfig", () => {
  it("reads a complete testnet setting, deriving the WebSocket base from the gateway's", () => {
    expect(resolveVenueConfig(TESTNET)).toEqual({
      ok: true,
      config: {
        gatewayUrl: "http://127.0.0.1:8081",
        wsUrl: "ws://127.0.0.1:8081",
        rpcUrl: "ws://127.0.0.1:9944",
        genesisHash: `0x${"ab".repeat(32)}`,
        venueId: 0,
        pallet: "VenueSettlement",
      },
    });
  });

  it("takes https to wss, and a path on this site to this site's origin", () => {
    const tls = resolveVenueConfig({ ...TESTNET, VENUE_GATEWAY_URL: "https://venue.example/api" });
    expect(tls.ok && tls.config.wsUrl).toBe("wss://venue.example/api");
    const proxied = resolveVenueConfig({ ...TESTNET, VENUE_GATEWAY_URL: "/venue", VENUE_RPC_URL: "/rpc" }, "https://app.example/");
    expect(proxied.ok && proxied.config).toMatchObject({ gatewayUrl: "/venue", wsUrl: "wss://app.example/venue", rpcUrl: "wss://app.example/rpc" });
    const explicit = resolveVenueConfig({ ...TESTNET, VENUE_GATEWAY_WS_URL: "ws://10.0.0.2:8081/" });
    expect(explicit.ok && explicit.config.wsUrl).toBe("ws://10.0.0.2:8081");
  });

  it("names every required setting that is missing, by its env key (UX learnings 9.9)", () => {
    expect(problems({})).toEqual([
      "VENUE_GATEWAY_URL is not set",
      "VENUE_RPC_URL is not set",
      "VENUE_GENESIS_HASH is not set",
      "VENUE_ID is not set",
      "VENUE_PALLET is not set",
    ]);
  });

  it("names a value that is set but wrong, and quotes it", () => {
    for (const [key, value] of [
      ["VENUE_GATEWAY_URL", "127.0.0.1:8081"],
      ["VENUE_GATEWAY_WS_URL", "http//nope"],
      ["VENUE_RPC_URL", "127.0.0.1:9944"],
      ["VENUE_GENESIS_HASH", "0x1234"],
      ["VENUE_ID", "1.5"],
      ["VENUE_ID", "-1"],
      ["VENUE_ID", "01"],
      ["VENUE_ID", "4294967296"],
      ["VENUE_PALLET", "Venue Settlement"],
    ]) {
      expect(problems({ ...TESTNET, [key]: value })).toEqual([expect.stringMatching(new RegExp(`^${key} .*: ${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`))]);
    }
    expect(problems({ ...TESTNET, VENUE_ID: "4294967295" })).toEqual([]);
  });

  it("cannot place a path on a site without the page's origin, and says which setting that leaves open", () => {
    expect(problems({ ...TESTNET, VENUE_GATEWAY_URL: "/venue" })).toEqual([
      "VENUE_GATEWAY_WS_URL is not set and cannot come from a path without the page's origin",
    ]);
  });
});

describe("the six keys, declared and read", () => {
  it("are in the env allowlist as optional, so a build without them still runs", () => {
    for (const name of VENUE_KEYS) expect(APP_ENV_KEYS.find((key) => key.name === name)).toMatchObject({ fallback: "" });
    expect(findMissingRequired({ GRAPHQL_URL: "a", POLKADEX_CHAIN: "b" })).toEqual([]);
  });

  it("are each read under their own name by src/config/venue.ts", () => {
    for (const name of VENUE_KEYS) expect(READER).toContain(`${name}: import.meta.env.VITE_${name},`);
  });
});
