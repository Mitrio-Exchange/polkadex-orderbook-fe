import { afterEach, expect, it, vi } from "vitest";

const settings = async () => { vi.resetModules(); return import("./bridge"); };
afterEach(() => vi.unstubAllEnvs());

// Read from the test networks on 2026-12-25: this chain takes USDT from this contract only (#418).
it("offers USDT on the test route, through the contract that this chain has registered", async () => {
  for (const name of ["VITE_BRIDGE_USDT_ADDRESS", "VITE_BRIDGE_USDT_HFT_ADDRESS"]) vi.stubEnv(name, undefined);
  const { getRouteSupportedTokens } = await settings();
  const coins = getRouteSupportedTokens("sepolia", "polkadex");
  expect(coins.map(({ id }) => id)).toEqual(["usdt"]);
  expect(coins[0]).toMatchObject({ decimals: 6, chains: {
    sepolia: { address: "0xEfEad3Fd6e56a1721789EeF2f23865D137f4AE69", hftAddress: "0x48224cdCa08DBEb1b388Ad1d408584C23e33DB3B" },
    polkadex: { assetId: "777001" },
  } });
});
