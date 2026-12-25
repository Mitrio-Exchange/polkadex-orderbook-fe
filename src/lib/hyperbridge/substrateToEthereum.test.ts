import { beforeEach, expect, it, vi } from "vitest";
import { BRIDGE_TOKENS } from "@/config/bridge";
import { BridgeStopped } from "@/lib/bridge/stopped";
import { transferSubstrateToEvm } from "./substrateToEthereum";

const mocks = vi.hoisted(() => ({
  metadata: vi.fn(),
  send: vi.fn(),
  enable: vi.fn(),
  terms: vi.fn(),
}));
vi.mock("./terms", () => ({ readBridgeTerms: mocks.terms }));
vi.mock("@polkadot/extension-dapp", () => ({
  web3Enable: mocks.enable,
  web3FromAddress: async () => ({ signer: { signPayload: vi.fn() } }),
}));
vi.mock("@polkadot/api", () => ({
  WsProvider: class {},
  ApiPromise: { create: async () => ({
    isConnected: true,
    query: { assets: { metadata: mocks.metadata } },
    tx: { hyperFungibleToken: { send: mocks.send } },
  }) },
}));

const request = { amount: "0.00000001", assetId: 3, recipient: "0x" + "a".repeat(40), senderAddress: "fixture",
  token: BRIDGE_TOKENS.weth, shownFee: 0n };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.enable.mockResolvedValue([{}]);
  mocks.terms.mockResolvedValue({ fee: 0n, least: 1n, most: null });
  mocks.metadata.mockResolvedValue({ toJSON: () => ({ decimals: 12 }) });
  mocks.send.mockReturnValue({
    signAndSend: async (_address: string, _options: unknown, done: (event: unknown) => void) =>
      done({ status: { isInBlock: true, asInBlock: { toHex: () => "fixture" } } }),
  });
});

it("always scales against chain metadata even when an old caller supplies EVM decimals", async () => {
  const legacy = { ...request, decimals: 18 };
  await transferSubstrateToEvm(legacy);
  expect(mocks.metadata).toHaveBeenCalledWith(3);
  expect(mocks.send).toHaveBeenCalledWith(expect.objectContaining({ assetId: 3, amount: 10000n }));
});

it.each([undefined, -1, 1.5, NaN])("refuses asset id %s before wallet access", async assetId => {
  await expect(transferSubstrateToEvm({ ...request, assetId: assetId as number })).rejects.toThrow();
  expect(mocks.enable).not.toHaveBeenCalled();
  expect(mocks.send).not.toHaveBeenCalled();
});

it.each([0, 1.5, 256, null, true])("rejects malformed chain precision %s", async decimals => {
  mocks.metadata.mockResolvedValue({ toJSON: () => ({ decimals }) });
  await expect(transferSubstrateToEvm(request)).rejects.toThrow();
  expect(mocks.enable).not.toHaveBeenCalled();
  expect(mocks.send).not.toHaveBeenCalled();
});

it("rejects a fractional base unit before constructing a transfer", async () => {
  await expect(transferSubstrateToEvm({ ...request, amount: "1.0000000000009" })).rejects.toThrow();
  expect(mocks.send).not.toHaveBeenCalled();
});

it("scales long decimals without a floating point round trip", async () => {
  await transferSubstrateToEvm({ ...request, amount: "123456.123456789123" });
  expect(mocks.send).toHaveBeenCalledWith(expect.objectContaining({ amount: 123456123456789123n }));
});

it("stops before the wallet if the scale changed since the balance was read", async () => {
  const stale = { ...request, expectedDecimals: 6 };
  await expect(transferSubstrateToEvm(stale)).rejects.toThrow();
  expect(mocks.enable).not.toHaveBeenCalled();
  expect(mocks.send).not.toHaveBeenCalled();
});

// The rules of the runtime and of our contract on the other side (#418).
const usdt = { ...request, assetId: 777001, token: BRIDGE_TOKENS.usdt, amount: "100", shownFee: 1_000_000n };
const usdtTerms = (more: object = {}) => {
  mocks.metadata.mockResolvedValue({ toJSON: () => ({ decimals: 6 }) });
  mocks.terms.mockResolvedValue({ fee: 1_000_000n, least: 1n, most: null, ...more });
};

it("sends the amount itself, without an expiry, when the fee is the one that was shown", async () => {
  usdtTerms();
  await transferSubstrateToEvm(usdt);
  expect(mocks.terms).toHaveBeenCalledWith(BRIDGE_TOKENS.usdt, false);
  expect(mocks.send).toHaveBeenCalledWith(expect.objectContaining({ assetId: 777001, amount: 100_000_000n, timeout: 0n }));
});

it.each([
  ["the fee changed", { fee: 2_000_000n }], ["less can be paid out today", { most: 99_999_999n }], ["the amount is too small now", { least: 100_000_001n }],
])("stops before the wallet when %s", async (_name, more) => {
  usdtTerms(more);
  const cause = await transferSubstrateToEvm(usdt).catch((e: unknown) => e);
  expect(cause).toBeInstanceOf(BridgeStopped);
  expect(cause).toMatchObject({ reason: "changed" });
  expect(mocks.enable).not.toHaveBeenCalled();
});

it("sends as much as can still be paid out today", async () => {
  usdtTerms({ most: 100_000_000n });
  await transferSubstrateToEvm(usdt);
  expect(mocks.send).toHaveBeenCalledOnce();
});

it("refuses a number that is not the coin's own", async () => {
  usdtTerms();
  await expect(transferSubstrateToEvm({ ...usdt, assetId: 3 })).rejects.toThrow();
  expect(mocks.enable).not.toHaveBeenCalled();
});

it("passes on that the bridge is closed for the coin", async () => {
  usdtTerms();
  mocks.terms.mockRejectedValue(new BridgeStopped("closed"));
  await expect(transferSubstrateToEvm(usdt)).rejects.toMatchObject({ reason: "closed" });
  expect(mocks.enable).not.toHaveBeenCalled();
});
