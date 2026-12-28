import { BRIDGE_TOKENS } from "@/config/bridge";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { BridgeProvider, useBridgeProvider } from "./BridgeProvider";

const fixture = vi.hoisted(() => ({
  evm: "0x" + "1".repeat(40), offline: false, native: vi.fn(), tokens: vi.fn(), address: "first", account: vi.fn(), metadata: vi.fn(),
}));
vi.mock("@orderbook/core/providers/user/profile", () => ({
  useProfile: () => ({ selectedAddresses: { mainAddress: fixture.address } }),
}));
// Every coin in the settings, so these reads are checked for each kind. WETH has no number of its own here.
vi.mock("@/config/bridge", async (original) => {
  const real = await original<typeof import("@/config/bridge")>();
  const coins = real.SEPOLIA_PDEX_TOKENS.map(token => token.id === "weth" ? { ...token, chains: { sepolia: token.chains.sepolia } } : token);
  return { ...real, getRouteSupportedTokens: () => coins };
});
vi.mock("wagmi", () => ({ useAccount: () => ({ isConnected: !!fixture.evm, address: fixture.evm }), useBalance: fixture.native }));
vi.mock("@/lib/hyperbridge/useHyperbridgeFees", () => ({ useHyperbridgeFees: () => ({ fees: {} }) }));
vi.mock("@/lib/hyperbridge/useSubstrateNativeBalance", () => ({ useSubstrateNativeBalance: () => ({ balance: null }) }));
vi.mock("@/lib/hyperbridge/useAllEvmTokenBalances", () => ({
  useAllEvmTokenBalances: fixture.tokens,
}));
vi.mock("@/lib/hyperbridge/substrateApiSingleton", () => ({
  getSubstrateApi: async () => fixture.offline ? Promise.reject(new Error("offline")) : ({ query: { assets: {
    metadata: { entries: fixture.metadata }, account: fixture.account,
  } } }),
}));

beforeEach(() => {
  fixture.evm = "0x" + "1".repeat(40);
  fixture.native.mockReset().mockReturnValue({});
  fixture.tokens.mockReset().mockReturnValue({ balances: new Map() });
  fixture.offline = false;
  fixture.address = "first";
  fixture.metadata.mockReset().mockResolvedValue([[{ args: [3] }, { toJSON: () => ({ symbol: "WETH", decimals: 12 }) }]]);
  fixture.account.mockReset().mockResolvedValue({ toJSON: () => ({ balance: "1500000000000" }) });
});

it("reads the selected wallet at the chain scale and drops the old balance on wallet change", async () => {
  const { result, rerender } = renderHook(useBridgeProvider, { wrapper: BridgeProvider });
  act(() => result.current.onSwitchChain());
  await waitFor(() => expect(result.current.selectedAssetBalance).toBe(1.5));
  expect(fixture.account).toHaveBeenCalledWith("3", "first");
  expect(result.current.substrateAssetIds.get("WETH")).toBe("3");
  expect(result.current.substrateDecimals.get("WETH")).toBe(12);
  fixture.account.mockImplementationOnce(() => new Promise(() => {}));
  fixture.address = "second";
  rerender();
  expect(result.current.selectedAssetBalance).toBeUndefined();
  expect(result.current.substrateAssetIds.size).toBe(0);
  await waitFor(() => expect(fixture.account).toHaveBeenCalledWith("3", "second"));
});

it("keeps a failed balance read distinct from an empty wallet", async () => {
  fixture.account.mockRejectedValueOnce(new Error("offline"));
  const { result } = renderHook(useBridgeProvider, { wrapper: BridgeProvider });
  act(() => result.current.onSwitchChain());
  await waitFor(() => expect(result.current.substrateAssetIds.get("WETH")).toBe("3"));
  expect(result.current.selectedAssetBalance).toBeUndefined();
});

it("never pairs a duplicate ticker with another asset's scale", async () => {
  fixture.metadata.mockResolvedValue([
    [{ args: [9] }, { toJSON: () => ({ symbol: "WETH", decimals: 18 }) }],
    [{ args: [3] }, { toJSON: () => ({ symbol: "WETH", decimals: 12 }) }],
    [{ args: [4] }, { toJSON: () => ({ symbol: "USDC", decimals: 6 }) }],
  ]);
  const { result } = renderHook(useBridgeProvider, { wrapper: BridgeProvider });
  await waitFor(() => expect(result.current.substrateAssetIds.has("USDC")).toBe(true));
  expect(result.current.substrateAssetIds.has("WETH")).toBe(false);
  expect(result.current.substrateDecimals.has("WETH")).toBe(false);
});

it.each(["weth", "usdc"])("leaves unread inbound %s unknown in the form and picker", id => {
  const { result } = renderHook(useBridgeProvider, { wrapper: BridgeProvider });
  const asset = BRIDGE_TOKENS[id];
  act(() => result.current.onSelectAsset(asset));
  expect(result.current.selectedAssetBalance).toBeUndefined();
  expect(result.current.sourceBalances).toContainEqual({ ticker: asset.ticker, amount: undefined });
});

it("reads native funds on the bridge chain and skips cached data after a failure", () => {
  const data = { value: 0n, decimals: 18 };
  fixture.native.mockReturnValue({ data });
  const { result, rerender } = renderHook(useBridgeProvider, { wrapper: BridgeProvider });
  expect(result.current.selectedAssetBalance).toBe(0);
  expect(fixture.native).toHaveBeenLastCalledWith(expect.objectContaining({ chainId: 11155111 }));
  fixture.native.mockReturnValue({ data, isError: true });
  rerender();
  expect(result.current.selectedAssetBalance).toBeUndefined();
});

it("uses the current connected address on the first render after a wallet change", () => {
  const { rerender } = renderHook(useBridgeProvider, { wrapper: BridgeProvider });
  fixture.tokens.mockClear();
  fixture.native.mockClear();
  fixture.evm = "0x" + "2".repeat(40);
  rerender();
  expect(fixture.tokens.mock.calls[0][0]).toBe(fixture.evm);
  expect(fixture.native.mock.calls[0][0].address).toBe(fixture.evm);
});

it("drops cached native funds on disconnect", () => {
  fixture.native.mockReturnValue({ data: { value: 100n, decimals: 2 } });
  const { result, rerender } = renderHook(useBridgeProvider, { wrapper: BridgeProvider });
  expect(result.current.selectedAssetBalance).toBe(1);
  fixture.evm = "";
  rerender();
  expect(result.current.selectedAssetBalance).toBeUndefined();
});

it.each([true, false])("tracks the selected asset while native loading is %s", nativeLoading => {
  fixture.native.mockReturnValue({ isLoading: nativeLoading });
  fixture.tokens.mockReturnValue({ balances: new Map(), isLoading: !nativeLoading });
  const { result } = renderHook(useBridgeProvider, { wrapper: BridgeProvider });
  expect(result.current.sourceBalancesLoading).toBe(nativeLoading);
  act(() => result.current.onSelectAsset(BRIDGE_TOKENS.usdc));
  expect(result.current.sourceBalancesLoading).toBe(!nativeLoading);
});

it("reports an outbound wallet change as loading before effects run", async () => {
  const snapshots: boolean[] = [];
  const { result, rerender } = renderHook(() => {
    const bridge = useBridgeProvider();
    if (fixture.address === "next") snapshots.push(bridge.sourceBalancesLoading);
    return bridge;
  }, { wrapper: BridgeProvider });
  act(() => result.current.onSwitchChain());
  await waitFor(() => expect(result.current.selectedAssetBalance).toBe(1.5));
  fixture.address = "next";
  rerender();
  expect(snapshots[0]).toBe(true);
  await waitFor(() => expect(result.current.sourceBalancesLoading).toBe(false));
});

it("finishes an offline lookup without keeping the previous wallet metadata", async () => {
  const { result, rerender } = renderHook(useBridgeProvider, { wrapper: BridgeProvider });
  act(() => result.current.onSwitchChain());
  await waitFor(() => expect(result.current.selectedAssetBalance).toBe(1.5));
  fixture.offline = true;
  fixture.address = "offline";
  rerender();
  await waitFor(() => expect(result.current.sourceBalancesLoading).toBe(false));
  expect(result.current.substrateAssetIds.size).toBe(0);
  expect(result.current.selectedAssetBalance).toBeUndefined();
});

it("ends the loading state on disconnect even when the old read never resolves", () => {
  fixture.metadata.mockReturnValueOnce(new Promise(() => {}));
  const { result, rerender } = renderHook(useBridgeProvider, { wrapper: BridgeProvider });
  act(() => result.current.onSwitchChain());
  expect(result.current.sourceBalancesLoading).toBe(true);
  fixture.address = "";
  rerender();
  expect(result.current.sourceBalancesLoading).toBe(false);
});

it("finds a coin by its own number, not by a name that another coin can also carry (#418)", async () => {
  fixture.metadata.mockResolvedValue([
    [{ args: [9] }, { toJSON: () => ({ symbol: "USDT", decimals: 12 }) }],
    [{ args: ["777001"] }, { toJSON: () => ({ symbol: "tUSDT", decimals: 6 }) }],
  ]);
  fixture.account.mockImplementation(async (id: string) => ({ toJSON: () => ({ balance: id === "777001" ? "2500000" : "9" }) }));
  const { result } = renderHook(useBridgeProvider, { wrapper: BridgeProvider });
  act(() => { result.current.onSwitchChain(); result.current.onSelectAsset(BRIDGE_TOKENS.usdt); });
  await waitFor(() => expect(result.current.selectedAssetBalance).toBe(2.5));
  expect(result.current.substrateAssetIds.get("USDT")).toBe("777001");
  expect(result.current.substrateDecimals.get("USDT")).toBe(6);
});

it("does not use another coin of the same name when its own number is missing", async () => {
  fixture.metadata.mockResolvedValue([[{ args: [9] }, { toJSON: () => ({ symbol: "USDT", decimals: 12 }) }]]);
  const { result } = renderHook(useBridgeProvider, { wrapper: BridgeProvider });
  act(() => { result.current.onSwitchChain(); result.current.onSelectAsset(BRIDGE_TOKENS.usdt); });
  await waitFor(() => expect(result.current.sourceBalancesLoading).toBe(false));
  expect(result.current.substrateAssetIds.has("USDT")).toBe(false);
  expect(result.current.selectedAssetBalance).toBeUndefined();
});
