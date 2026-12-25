// @vitest-environment jsdom
import { renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { BRIDGE_TOKENS } from "@/config/bridge";
import { transferTokens } from "./ethereumToSubstrate";
import { transferSubstrateToEvm } from "./substrateToEthereum";
import { useHyperbridgeFees } from "./useHyperbridgeFees";

// The fee quote, and the transaction in both directions, read one relayer fee (#413). Another number
// than the real one stands in for it here, so a zero typed into one of them shows. The screen's own
// use of it is in src/pages/Bridge.test.tsx.
const net = vi.hoisted(() => ({ out: vi.fn(), in: vi.fn(), quote: vi.fn() }));
vi.mock("@/config/bridge", async (original) => ({ ...await original<object>(), RELAYER_FEE: 7n }));
vi.mock("./terms", () => ({ readBridgeTerms: async () => ({ fee: 0n, least: 1n, most: null }) }));
vi.mock("@hyperbridge/sdk", () => ({ WrappedHyperFungibleTokenABI: [] }));
vi.mock("viem", async (original) => ({
  ...await original<object>(),
  createPublicClient: () => ({
    readContract: async ({ functionName, args }: { functionName: string; args: [object] }) => {
      if (functionName === "isWeth") return true;
      net.quote(args[0]);
      return 0n;
    },
    simulateContract: async () => undefined,
  }),
  getContract: () => ({ write: { send: async ([params]: [object]) => { net.in(params); throw new Error("sent"); } } }),
}));
vi.mock("@polkadot/extension-dapp", () => ({
  web3Enable: async () => [{}], web3FromAddress: async () => ({ signer: { signPayload: vi.fn() } }),
}));
vi.mock("@polkadot/api", () => ({ WsProvider: class {}, ApiPromise: { create: async () => ({
  isConnected: true, query: { assets: { metadata: async () => ({ toJSON: () => ({ decimals: 6 }) }) } },
  tx: { hyperFungibleToken: { send: net.out } },
}) } }));

it("is zero", async () => {
  expect((await vi.importActual<{ RELAYER_FEE: bigint }>("@/config/bridge")).RELAYER_FEE).toBe(0n);
});

it("goes into the transaction towards this chain", async () => {
  await expect(transferTokens({ amount: "1", token: BRIDGE_TOKENS.weth, shownFee: 0n, walletClient: {} as never,
    address: "0x1111111111111111111111111111111111111111", recipient: `0x${"22".repeat(32)}` })).rejects.toThrow("sent");
  expect(net.in).toHaveBeenCalledWith(expect.objectContaining({ relayerFee: 7n }));
});

it("goes into the transaction away from this chain", async () => {
  net.out.mockImplementation(() => { throw new Error("sent"); });
  await expect(transferSubstrateToEvm({ amount: "1", assetId: 3, token: BRIDGE_TOKENS.weth, shownFee: 0n, recipient: `0x${"a".repeat(40)}`, senderAddress: "fixture" }))
    .rejects.toThrow("sent");
  expect(net.out).toHaveBeenCalledWith(expect.objectContaining({ relayerFee: 7n }));
});

it("goes into the fee quote", async () => {
  net.quote.mockClear();
  renderHook(() => useHyperbridgeFees({ amount: 1, recipientAddress: `0x${"22".repeat(32)}`, assetTicker: "ETH" }));
  await waitFor(() => expect(net.quote).toHaveBeenCalledWith(expect.objectContaining({ relayerFee: 7n })), { timeout: 3000 });
});
