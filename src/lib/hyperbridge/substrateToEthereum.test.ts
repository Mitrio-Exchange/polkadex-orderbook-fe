import { beforeEach, expect, it, vi } from "vitest";
import { transferSubstrateToEvm } from "./substrateToEthereum";

const mocks = vi.hoisted(() => ({
  metadata: vi.fn(),
  send: vi.fn(),
  enable: vi.fn(),
}));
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

const request = { amount: "0.00000001", assetId: 3, recipient: "0x" + "a".repeat(40), senderAddress: "fixture" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.enable.mockResolvedValue([{}]);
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
