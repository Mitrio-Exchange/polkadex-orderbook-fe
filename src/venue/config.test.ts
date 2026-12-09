import { describe, expect, it } from "vitest";
import { APP_ENV_KEYS, buildRuntimeConfig, findMissingRequired } from "@/config/envKeys";
import READER from "@/config/venue.ts?raw";
import { VENUE_KEYS, resolveVenueConfig } from "./config";

const { readFileSync } = globalThis.process.getBuiltinModule("node:fs");
const EXAMPLE = readFileSync(".env.example", "utf8");

// The private testnet of the 19 October redeploy at bce9c5f, as its operations note gives it.
const TESTNET = {
  VENUE_GATEWAY_URL: "http://127.0.0.1:8081/",
  VENUE_RPC_URL: "ws://127.0.0.1:9944",
  VENUE_GENESIS_HASH: "0xE28FEE3A101456781A10D4904289BFF183716D0EAAEBED07A990C295BE31655C",
  VENUE_ID: "0",
  VENUE_PALLET: "VenueSettlement",
  VENUE_NATIVE_SYMBOL: "Unit",
  VENUE_NATIVE_DECIMALS: "12",
};

const problems = (env: Record<string, string>, origin?: string) => {
  const result = resolveVenueConfig(env, origin);
  return result.ok ? [] : result.problems;
};

describe("resolveVenueConfig", () => {
  it("reads the testnet's settings, deriving the WebSocket base from the gateway's", () => {
    expect(resolveVenueConfig(TESTNET)).toEqual({
      ok: true,
      config: {
        gatewayUrl: "http://127.0.0.1:8081",
        wsUrl: "ws://127.0.0.1:8081",
        rpcUrl: "ws://127.0.0.1:9944",
        genesisHash: "0xe28fee3a101456781a10d4904289bff183716d0eaaebed07a990c295be31655c",
        venueId: 0,
        pallet: "VenueSettlement",
        nativeAssetId: "native",
        nativeSymbol: "Unit",
        nativeDecimals: 12,
        sponsoredRegistration: false,
      },
    });
  });

  it("offers sponsored registration only when VENUE_SPONSORED_REGISTRATION is true (ruling 77)", () => {
    const sponsored = (value?: string) => {
      const result = resolveVenueConfig({ ...TESTNET, VENUE_SPONSORED_REGISTRATION: value });
      return result.ok && result.config.sponsoredRegistration;
    };
    expect([sponsored(), sponsored(""), sponsored("false"), sponsored("true")]).toEqual([false, false, false, true]);
  });

  it("takes an IPFS build's absolute gateway, its WebSocket base following (ruling 75)", () => {
    const ipfs = resolveVenueConfig(
      { ...TESTNET, VENUE_GATEWAY_URL: "https://gateway.venue.example", VENUE_RPC_URL: "wss://node.venue.example" },
      "https://bafy.ipfs.example"
    );
    expect(ipfs.ok && ipfs.config).toMatchObject({
      gatewayUrl: "https://gateway.venue.example",
      wsUrl: "wss://gateway.venue.example",
      rpcUrl: "wss://node.venue.example",
    });
  });

  it("takes https to wss, and a path on this site to this site's origin", () => {
    const tls = resolveVenueConfig({ ...TESTNET, VENUE_GATEWAY_URL: "https://venue.example/api" });
    expect(tls.ok && tls.config.wsUrl).toBe("wss://venue.example/api");
    const proxied = resolveVenueConfig({ ...TESTNET, VENUE_GATEWAY_URL: "/venue", VENUE_RPC_URL: "/rpc" }, "https://app.example/");
    expect(proxied.ok && proxied.config).toMatchObject({
      gatewayUrl: "https://app.example/venue",
      wsUrl: "wss://app.example/venue",
      rpcUrl: "wss://app.example/rpc",
    });
    // "/" is this site itself: the demo's /v1 proxy, whose gateway routes are under /v1 already.
    const root = resolveVenueConfig({ ...TESTNET, VENUE_GATEWAY_URL: "/" }, "http://127.0.0.1:5173");
    expect(root.ok && root.config).toMatchObject({ gatewayUrl: "http://127.0.0.1:5173", wsUrl: "ws://127.0.0.1:5173" });
    const explicit = resolveVenueConfig({ ...TESTNET, VENUE_GATEWAY_WS_URL: "ws://10.0.0.2:8081/" });
    expect(explicit.ok && explicit.config.wsUrl).toBe("ws://10.0.0.2:8081");
  });

  it("names every setting that is missing, by its env key (UX learnings 9.9)", () => {
    expect(problems({})).toEqual([
      "VENUE_GATEWAY_URL is not set",
      "VENUE_RPC_URL is not set",
      "VENUE_GENESIS_HASH is not set",
      "VENUE_ID is not set",
      "VENUE_PALLET is not set",
      "VENUE_NATIVE_SYMBOL is not set",
      "VENUE_NATIVE_DECIMALS is not set",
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
      ["VENUE_NATIVE_SYMBOL", "V Q"],
      ["VENUE_NATIVE_SYMBOL", "ABCDEFGHIJKLM"],
      ["VENUE_NATIVE_DECIMALS", "39"],
      ["VENUE_NATIVE_DECIMALS", "012"],
      ["VENUE_NATIVE_DECIMALS", "6.5"],
      ["VENUE_SPONSORED_REGISTRATION", "yes"],
      ["VENUE_SPONSORED_REGISTRATION", "TRUE"],
    ]) {
      expect(problems({ ...TESTNET, [key]: value })).toEqual([expect.stringMatching(new RegExp(`^${key} .*: ${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`))]);
    }
    expect(problems({ ...TESTNET, VENUE_ID: "4294967295", VENUE_NATIVE_DECIMALS: "38" })).toEqual([]);
  });

  it("cannot place a path on a site without the page's origin, and says which setting that leaves open", () => {
    expect(problems({ ...TESTNET, VENUE_GATEWAY_URL: "/venue" })).toEqual([
      "VENUE_GATEWAY_WS_URL is not set and cannot come from a path without the page's origin",
    ]);
  });
});

describe("the venue keys, declared and read", () => {
  it("are in the env allowlist, and a build without the five that have no default stops and names them", () => {
    for (const name of VENUE_KEYS) expect(APP_ENV_KEYS.some((key) => key.name === name)).toBe(true);
    expect(findMissingRequired({})).toEqual([
      "VENUE_GATEWAY_URL",
      "VENUE_RPC_URL",
      "VENUE_GENESIS_HASH",
      "VENUE_ID",
      "VENUE_PALLET",
    ]);
    expect(findMissingRequired(TESTNET)).toEqual([]);
  });

  it("default only the native token's display, to what polkadot.js shows for a chain that declares none, and sponsoring off", () => {
    const defaults = Object.fromEntries(VENUE_KEYS.map((name) => [name, APP_ENV_KEYS.find((key) => key.name === name)?.fallback]));
    expect(defaults).toEqual({
      VENUE_GATEWAY_URL: undefined,
      VENUE_GATEWAY_WS_URL: "",
      VENUE_RPC_URL: undefined,
      VENUE_GENESIS_HASH: undefined,
      VENUE_ID: undefined,
      VENUE_PALLET: undefined,
      VENUE_NATIVE_SYMBOL: "Unit",
      VENUE_NATIVE_DECIMALS: "12",
      VENUE_SPONSORED_REGISTRATION: "false",
    });
    const built = buildRuntimeConfig({ ...TESTNET, VENUE_NATIVE_SYMBOL: "", VENUE_NATIVE_DECIMALS: "" });
    expect([built.VENUE_NATIVE_SYMBOL, built.VENUE_NATIVE_DECIMALS]).toEqual(["Unit", "12"]);
    const sponsored = resolveVenueConfig({ ...TESTNET, VENUE_SPONSORED_REGISTRATION: buildRuntimeConfig(TESTNET).VENUE_SPONSORED_REGISTRATION });
    expect(sponsored.ok && sponsored.config.sponsoredRegistration).toBe(false);
  });

  it("are each read under their own name by src/config/venue.ts", () => {
    for (const name of VENUE_KEYS) expect(READER).toContain(`${name}: import.meta.env.VITE_${name},`);
  });

  it("resolve from .env.example's VENUE block as a build reads it, on the page's own origin", () => {
    const lines = EXAMPLE.split("\n").map((line) => /^(VENUE_[A-Z_]+)=(.*)$/.exec(line.trim()));
    const example = Object.fromEntries(lines.flatMap((m) => (m ? [[m[1], m[2]]] : [])));
    expect(Object.keys(example)).toEqual(expect.arrayContaining([...VENUE_KEYS]));
    const built = buildRuntimeConfig(example);
    const result = resolveVenueConfig(Object.fromEntries(VENUE_KEYS.map((name) => [name, built[name]])), "http://127.0.0.1:5173");
    expect(result).toMatchObject({ ok: true, config: { gatewayUrl: "http://127.0.0.1:5173", sponsoredRegistration: false } });
  });
});
