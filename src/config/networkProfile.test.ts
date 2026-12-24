import { expect, it } from "vitest";
import { selectNetworkProfile } from "./networkProfile";
import { buildRuntimeConfig } from "./envKeys";

it.each(["NaN", "-1", "46", "47", "16384"])("refuses invalid wallet address prefix %s on testnet", prefix => {
  expect(() => selectNetworkProfile({ CHAIN_SS58: prefix }, "testnet")).toThrow(/CHAIN_SS58/);
});
it("uses the same testnet address prefix for the browser and the wallet", () => {
  expect(buildRuntimeConfig(selectNetworkProfile({NEXT_PUBLIC_CHAIN_SS58: "42"}, "testnet")).CHAIN_SS58).toBe("42");
});

it("rejects a second spelling of the same primary RPC, including the default TLS port",()=>{
  expect(()=>selectNetworkProfile({VENUE_RPC_URL:"wss://rpc.exchange/path",
    VENUE_FALLBACK_RPC_URL:"wss://RPC.exchange:443/path"},"testnet")).toThrow(/VENUE_FALLBACK_RPC_URL/);
});
it("names the faulty primary setting when a fallback is present",()=>{
  expect(()=>selectNetworkProfile({VENUE_RPC_URL:"invalid rpc",
    VENUE_FALLBACK_RPC_URL:"wss://second.exchange"},"testnet")).toThrow(/VENUE_RPC_URL/);
});

it.each([["", ""], [undefined, ""], ["beta", "beta"]])("takes %j as the release stage", (stage, seen) => {
  expect(buildRuntimeConfig(selectNetworkProfile({ RELEASE_STAGE: stage }, "testnet")).RELEASE_STAGE).toBe(seen);
});
it.each(["Beta", "public", "true"])("refuses %s as a release stage, which would silently preset the higher limit", stage => {
  expect(() => selectNetworkProfile({ RELEASE_STAGE: stage }, "testnet")).toThrow(/RELEASE_STAGE/);
});
