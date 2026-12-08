import { expect, it } from "vitest";
import { selectNetworkProfile } from "./networkProfile";
import { buildRuntimeConfig } from "./envKeys";

it.each(["NaN", "-1", "46", "47", "16384"])("refuses invalid wallet address prefix %s on testnet", prefix => {
  expect(() => selectNetworkProfile({ CHAIN_SS58: prefix }, "testnet")).toThrow(/CHAIN_SS58/);
});
it("uses the same testnet address prefix for the browser and the wallet", () => {
  expect(buildRuntimeConfig(selectNetworkProfile({NEXT_PUBLIC_CHAIN_SS58: "42"}, "testnet")).CHAIN_SS58).toBe("42");
});
