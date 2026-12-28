// @vitest-environment jsdom
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useAllEvmTokenBalances } from "./useAllEvmTokenBalances";
import { useHyperbridgeFees } from "./useHyperbridgeFees";

/*
  A mainnet build, from the settings to the wallet (#414): Ethereum itself, USDT, and nothing at all
  while the contract is not in the settings.
*/
const CONTRACT = "0x1234567890123456789012345678901234567890";
const USDT = "0xdAC17F958D2ee523a2206206994597C13D831ec7";
const GENESIS = "0x3920bcb4960a1eef5580cd5367ff3f430eef052774f78468852f7b9cb39f8a3c";
const net = vi.hoisted(() => ({ genesis: "", chains: [] as number[], asked: [] as unknown[], wallet: [] as unknown[], allowance: 0n, contract: "", evmId: 1, left: 9n }));
vi.mock("@/config/activeNetwork", () => ({ activeNetwork: { network: "mainnet", chainName: "Polkadex", bridgeSymbol: "PDEX", ss58: 88,
  genesisHash: "0x3920bcb4960a1eef5580cd5367ff3f430eef052774f78468852f7b9cb39f8a3c" } }));
vi.mock("@hyperbridge/sdk", () => ({ WrappedHyperFungibleTokenABI: [] }));
vi.mock("viem", async (original) => ({
  ...await original<typeof import("viem")>(),
  createPublicClient: ({ chain }: { chain: { id: number } }) => { net.chains.push(chain.id); return {
    getChainId: async () => net.evmId,
    readContract: async ({ functionName, address }: { functionName: string; address: string }) => {
      net.asked.push([functionName, address]);
      return { isWeth: false, feeOf: [true, 1_000_000n, 1n], minAmountOf: 10_000n, allowance: net.allowance, quote: 5n, leftToday: net.left, balanceOf: 2_500_000n }[functionName];
    },
    simulateContract: async () => undefined,
    waitForTransactionReceipt: async () => ({ status: "success", logs: [] }),
  }; },
  getContract: ({ address }: { address: string }) => ({ write: { send: async ([params]: [object], { chain }: { chain: { id: number } }) => {
    net.wallet.push(["send", address, chain.id, params]);
    throw new Error("sent");
  } } }),
}));
vi.mock("./substrateApiSingleton", () => ({ getSubstrateApi: async (url: string) => {
  net.asked.push(["chain", url]);
  const answer = (value: unknown) => async (...args: unknown[]) => { net.asked.push(args); return { toJSON: () => value }; };
  return { genesisHash: { toHex: () => net.genesis }, query: { hyperFungibleToken: { tokenContracts: answer(net.contract), precisions: answer(6) },
    ismpParams: { bridgeFees: answer("2000000"), feeCollector: answer("someone") }, assets: { metadata: answer({ decimals: 6 }) } } };
} }));
vi.mock("@polkadot/extension-dapp", () => ({ web3Enable: async () => [{}], web3FromAddress: async () => ({ signer: { signPayload: vi.fn() } }) }));
vi.mock("@polkadot/api", () => ({ WsProvider: class { constructor(url: string) { net.asked.push(["sender", url]); } }, ApiPromise: { create: async () => ({
  isConnected: true, query: { assets: { metadata: async () => ({ toJSON: () => ({ decimals: 6 }) }) } },
  tx: { hyperFungibleToken: { send: (params: object) => { net.wallet.push(["back", params]); throw new Error("sent"); } } },
}) } }));
const walletClient = { writeContract: async ({ address, functionName, args, chain }: { address: string; functionName: string; args: unknown[]; chain: { id: number } }) => {
  net.wallet.push([functionName, address, chain.id, ...args]);
  net.allowance = args[1] as bigint;
  return "hash";
} };
const load = async (contract: string) => {
  vi.stubEnv("VITE_BRIDGE_ETHEREUM_USDT_CONTRACT", contract);
  vi.stubEnv("VITE_BRIDGE_ETHEREUM_RPC_URL", "https://one.example");
  vi.stubEnv("VITE_BRIDGE_DESTINATION_RPC_URL", "wss://chain.example");
  vi.resetModules();
  const [{ BRIDGE_TOKENS }, { transferTokens }, { readBridgeTerms }] = await Promise.all([import("@/config/bridge"), import("./ethereumToSubstrate"), import("./terms")]);
  const token = BRIDGE_TOKENS.usdt;
  const send = () => transferTokens({ amount: "100", token, shownFee: 1_000_000n, walletClient: walletClient as never,
    address: "0x1111111111111111111111111111111111111111", recipient: `0x${"22".repeat(32)}` }).catch((cause: { reason?: string; message: string }) => cause.reason ?? cause.message);
  return { send, rules: (inbound: boolean) => readBridgeTerms(token, inbound).catch((cause: { reason: string }) => cause.reason) };
};
beforeEach(() => {
  Object.assign(net, { genesis: GENESIS, chains: [], asked: [], wallet: [], allowance: 0n, contract: CONTRACT, evmId: 1, left: 9n });
  // The build gives a setting that is not set as an empty text.
  vi.stubEnv("VITE_POLKADEX_STATE_MACHINE", "");
  return () => vi.unstubAllEnvs();
});

it("approves and sends USDT on Ethereum, through the contract in the settings", async () => {
  const { send } = await load(CONTRACT);
  expect(await send()).toBe("sent");
  expect(net.wallet).toEqual([
    ["approve", USDT, 1, CONTRACT, 101_000_000n],
    ["send", CONTRACT, 1, expect.objectContaining({ dest: "0x5355425354524154452d50444558", amount: 100_000_000n, timeout: 0n, relayerFee: 0n })],
  ]);
  expect(new Set(net.chains)).toEqual(new Set([1]));
});

it("asks this chain about Ethereum itself", async () => {
  const { rules } = await load(CONTRACT);
  expect(await rules(false)).toEqual({ fee: 2_000_000n, least: 1n, most: 9n });
  expect(net.asked).toEqual(expect.arrayContaining([["chain", "wss://chain.example"], [{ Evm: 1 }, "777001"], ["777001", { Evm: 1 }]]));
});

it("sends back to Ethereum itself, from the Polkadex mainnet", async () => {
  net.left = 100_000_000n;
  await load(CONTRACT);
  const [{ BRIDGE_TOKENS }, { transferSubstrateToEvm }] = await Promise.all([import("@/config/bridge"), import("./substrateToEthereum")]);
  await expect(transferSubstrateToEvm({ amount: "100", assetId: 777001, token: BRIDGE_TOKENS.usdt, shownFee: 2_000_000n,
    recipient: `0x${"a".repeat(40)}`, senderAddress: "fixture" })).rejects.toThrow("sent");
  expect(net.wallet).toEqual([["back", expect.objectContaining({ assetId: 777001, destination: { Evm: 1 }, amount: 100_000_000n, timeout: 0n, relayerFee: 0n })]]);
  expect(net.asked).toContainEqual(["sender", "wss://chain.example"]);
});

it("does nothing without the contract in the settings", async () => {
  const { send, rules } = await load("");
  expect(await rules(true)).toBe("closed");
  expect(await rules(false)).toBe("closed");
  expect(await send()).not.toBe("sent");
  expect([net.wallet, net.asked, net.chains]).toEqual([[], [], []]);
});

it("is closed when the endpoint for this chain is another chain", async () => {
  net.genesis = "0xf6e25502c425ac7995b8910fbc038813faa8d68277567cde98c61cc94ce02bf7";
  const { send, rules } = await load(CONTRACT);
  expect(await rules(true)).toBe("closed");
  expect(await rules(false)).toBe("closed");
  expect(await send()).toBe("closed");
  expect(net.wallet).toEqual([]);
});

it("is closed when the Ethereum endpoint is a test network", async () => {
  net.evmId = 11155111;
  const { send } = await load(CONTRACT);
  expect(await send()).toBe("closed");
  expect(net.wallet).toEqual([]);
});

it("reads the balance and the fee quote on Ethereum", async () => {
  const me = "0x1111111111111111111111111111111111111111";
  const tokens = [{ ticker: "USDT", tokenAddress: USDT as `0x${string}`, decimals: 6 }];
  const { result } = renderHook(() => useAllEvmTokenBalances(me, tokens));
  await waitFor(() => expect(result.current.balances.get("USDT")).toBe(2.5));
  expect(net.asked).toContainEqual(["balanceOf", USDT]);
  renderHook(() => useHyperbridgeFees({ amount: 1, recipientAddress: `0x${"22".repeat(32)}`, assetTicker: "USDT", hftAddress: CONTRACT }));
  await waitFor(() => expect(net.asked).toContainEqual(["quote", CONTRACT]), { timeout: 3000 });
  expect(new Set(net.chains)).toEqual(new Set([1]));
});
