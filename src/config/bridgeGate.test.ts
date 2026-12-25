import { afterEach, expect, it, vi } from "vitest";

const active = vi.hoisted(() => ({ network: "mainnet", project: "public-fixture-id" }));
vi.mock("./activeNetwork", () => ({ activeNetwork: { get network() { return active.network; }, chainName: "Chain", bridgeSymbol: "TEST" } }));
vi.mock("@web3modal/wagmi/react/config", () => ({ defaultWagmiConfig: vi.fn() }));
vi.mock("./walletMetadata", async (original) => ({ ...await original<object>(), bridgeProjectId: () => active.project }));
const open = async (network: string, contract: string, project = "public-fixture-id") => {
  Object.assign(active, { network, project });
  vi.stubEnv("VITE_BRIDGE_ETHEREUM_USDT_CONTRACT", contract);
  vi.resetModules();
  return (await import("./wagmi")).bridgeExecutionEnabled;
};
afterEach(() => vi.unstubAllEnvs());
const CONTRACT = "0x1234567890123456789012345678901234567890";

// The mainnet bridge stays closed until its contract is in the settings (#414).
it.each([
  ["mainnet", CONTRACT, "public-fixture-id", true], ["mainnet", "", "public-fixture-id", false], ["mainnet", CONTRACT, "", false],
  ["testnet", "", "public-fixture-id", true], ["testnet", "", "", false],
])("on %s with the contract '%s' and the project '%s' the bridge can send: %s", async (network, contract, project, expected) => {
  expect(await open(network, contract, project)).toBe(expected);
});
