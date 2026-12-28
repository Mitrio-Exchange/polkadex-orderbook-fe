import { afterEach, expect, it, vi } from "vitest";

const active = vi.hoisted(() => ({ network: "testnet" }));
vi.mock("./activeNetwork", async (original) => {
  const { activeNetwork } = await original<typeof import("./activeNetwork")>();
  return { activeNetwork: { ...activeNetwork, get network() { return active.network; } } };
});
const settings = async (network = "testnet") => { active.network = network; vi.resetModules(); return import("./bridge"); };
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

// One build has one network on the other side (#414).
const CONTRACT = "0x1234567890123456789012345678901234567890";
it("uses the test network of Ethereum, and only that, for a testnet build", async () => {
  vi.stubEnv("VITE_BRIDGE_ETHEREUM_USDT_CONTRACT", CONTRACT);
  const { EVM_NETWORK, EVM_CHAIN, SUPPORTED_EVM_CHAIN_IDS, BRIDGE_CHAINS } = await settings();
  expect(EVM_NETWORK).toBe(BRIDGE_CHAINS.sepolia);
  expect(EVM_CHAIN.id).toBe(11155111);
  expect(SUPPORTED_EVM_CHAIN_IDS).toEqual([11155111]);
  expect(BRIDGE_CHAINS.polkadex.name).toMatch(/Testnet$/);
});

it("uses Ethereum, and only that, for a mainnet build", async () => {
  vi.stubEnv("VITE_BRIDGE_ETHEREUM_USDT_CONTRACT", CONTRACT);
  vi.stubEnv("VITE_BRIDGE_ETHEREUM_RPC_URL", "https://one.example,https://two.example");
  vi.stubEnv("VITE_BRIDGE_DESTINATION_RPC_URL", "wss://chain.example");
  const { EVM_NETWORK, EVM_CHAIN, SUPPORTED_EVM_CHAIN_IDS, BRIDGE_CHAINS, bridgeContractSet, getRouteSupportedTokens } = await settings("mainnet");
  // The host and the number come from the CEO's answers on #91. USDT is Tether's own contract.
  expect(EVM_NETWORK).toMatchObject({ id: "ethereum", name: "Ethereum", chainId: 1, stateMachineId: "EVM-1",
    ismpHost: "0x620128E2B19193d6Bd244a3AC8D3bBa0541B19c3", rpcUrl: "https://one.example,https://two.example" });
  expect(EVM_CHAIN.id).toBe(1);
  expect(SUPPORTED_EVM_CHAIN_IDS).toEqual([1]);
  expect(BRIDGE_CHAINS.polkadex).toMatchObject({ stateMachineId: "SUBSTRATE-PDEX", wsUrl: "wss://chain.example" });
  expect(BRIDGE_CHAINS.polkadex.name).not.toMatch(/test/i);
  const coins = getRouteSupportedTokens(EVM_NETWORK.id, "polkadex");
  expect(coins.map(({ id }) => id)).toEqual(["usdt"]);
  expect(coins[0].chains).toMatchObject({ polkadex: { assetId: "777001" },
    ethereum: { address: "0xdAC17F958D2ee523a2206206994597C13D831ec7", hftAddress: CONTRACT } });
  expect(bridgeContractSet).toBe(true);
});

it.each([undefined, ""])("has no default for the mainnet contract (%j)", async (value) => {
  vi.stubEnv("VITE_BRIDGE_ETHEREUM_USDT_CONTRACT", value);
  const { BRIDGE_TOKENS, bridgeContractSet } = await settings("mainnet");
  expect(BRIDGE_TOKENS.usdt.chains.ethereum.hftAddress).toBeUndefined();
  expect(bridgeContractSet).toBe(false);
});

it("never falls back to the test network's endpoint on mainnet", async () => {
  vi.stubEnv("VITE_BRIDGE_DESTINATION_RPC_URL", undefined);
  vi.stubEnv("VITE_BRIDGE_ETHEREUM_RPC_URL", undefined);
  const { BRIDGE_CHAINS } = await settings("mainnet");
  expect(BRIDGE_CHAINS.polkadex).toMatchObject({ wsUrl: "" });
  expect(BRIDGE_CHAINS.ethereum).toMatchObject({ rpcUrl: "" });
});

// The build gives a setting that is not set to the app as an empty text (envKeys.ts).
it.each(["testnet", "mainnet"])("takes the default for a setting that is left empty on %s", async (network) => {
  for (const name of ["POLKADEX_STATE_MACHINE", "BRIDGE_ISMP_HOST", "BRIDGE_SEPOLIA_RPC_URL", "BRIDGE_DESTINATION_RPC_URL", "BRIDGE_INDEXER_URL",
    "BRIDGE_USDT_ADDRESS", "BRIDGE_USDT_HFT_ADDRESS"]) vi.stubEnv(`VITE_${name}`, "");
  const { BRIDGE_CHAINS, BRIDGE_TOKENS, BRIDGE_ROUTES } = await settings(network);
  expect(BRIDGE_CHAINS.polkadex.stateMachineId).toBe("SUBSTRATE-PDEX");
  expect(BRIDGE_CHAINS.sepolia).toMatchObject({ ismpHost: "0x9AA003594d59C62EE17A73A569Fd7B1DbdBd71E1", rpcUrl: expect.stringMatching(/^https:/) });
  expect((BRIDGE_CHAINS.polkadex as { wsUrl: string }).wsUrl).toBe(network === "testnet" ? "wss://polkadex-testnet.polkadex.ee" : "");
  expect(BRIDGE_TOKENS.usdt.chains.sepolia).toEqual({ address: "0xEfEad3Fd6e56a1721789EeF2f23865D137f4AE69", hftAddress: "0x48224cdCa08DBEb1b388Ad1d408584C23e33DB3B" });
  expect(BRIDGE_ROUTES[0].indexerUrl).toMatch(/^https:/);
});
