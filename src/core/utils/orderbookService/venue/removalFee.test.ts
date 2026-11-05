// @vitest-environment node
import type { ApiPromise } from "@polkadot/api";
import { TypeRegistry } from "@polkadot/types/create";
import { afterEach, describe, expect, it, vi } from "vitest";
import { quoteRemovalFee } from "./removalFee";
import type { ChainCalls } from "./chain";

const registry = new TypeRegistry();
const config = { genesisHash: `0x${"33".repeat(32)}`, venueId: 0, nativeSymbol: "UNIT", nativeDecimals: 12 };
const main = `0x${"11".repeat(32)}`, proxy = `0x${"22".repeat(32)}`;
const fixture = () => {
  const properties = vi.fn(async () => registry.createType("ChainProperties", { tokenSymbol: ["UNIT"], tokenDecimals: [12] }));
  const paymentInfo = vi.fn(async () => registry.createType("RuntimeDispatchInfo", { partialFee: "9007199254740993001", weight: { refTime: 1, proofSize: 0 }, class: "Normal" }));
  const call = { method: { toHex: () => "0x0102" }, paymentInfo, signAsync: vi.fn() };
  const calls = { removeProxy: vi.fn(async () => call) };
  const api = { isReady: Promise.resolve(), genesisHash: registry.createType("Hash", config.genesisHash),
    runtimeVersion: { specVersion: registry.createType("u32", 1), transactionVersion: registry.createType("u32", 1) },
    rpc: { system: { properties } } };
  const run = () => quoteRemovalFee(api as unknown as ApiPromise, config, main, proxy, calls as unknown as ChainCalls);
  return { api, call, calls, paymentInfo, properties, run };
};
afterEach(() => vi.useRealTimers());
describe("runtime removal fee", () => {
  it("quotes the actual call for its owner, with real codec fields and no wallet", async () => {
    const f = fixture(); const result = await f.run();
    expect(result.quote).toMatchObject({ main, proxy, fee: "9007199254740993001", decimals: 12, symbol: "UNIT", tokenSource: "node", callHex: "0x0102" });
    expect(result.call).toBe(f.call);
    expect(f.calls.removeProxy).toHaveBeenCalledWith(proxy);
    expect(f.paymentInfo).toHaveBeenCalledWith(main, { tip: 0 });
    expect(f.call.signAsync).not.toHaveBeenCalled();
  });
  it("supports the backend dev node's absent token properties without library defaults", async () => {
    const f = fixture(); f.properties.mockResolvedValue(registry.createType("ChainProperties", {}));
    expect((await f.run()).quote).toMatchObject({ symbol: "UNIT", decimals: 12, tokenSource: "settings" });
  });
  it.each([{ tokenSymbol: ["OTHER"], tokenDecimals: [12] }, { tokenSymbol: ["UNIT"], tokenDecimals: [10] },
    { tokenSymbol: ["UNIT", "OTHER"], tokenDecimals: [12, 12] }, { tokenSymbol: ["UNIT"] }])("refuses conflicting or incomplete token properties: %j", async (props) => {
    const f = fixture(); f.properties.mockResolvedValue(registry.createType("ChainProperties", props));
    await expect(f.run()).rejects.toThrow();
  });
  it("refuses a wrong chain before quoting", async () => {
    const f = fixture(); f.api.genesisHash = registry.createType("Hash", `0x${"aa".repeat(32)}`);
    await expect(f.run()).rejects.toThrow(); expect(f.paymentInfo).not.toHaveBeenCalled();
  });
  it("refuses a runtime upgrade during the estimate", async () => {
    const f = fixture(); f.paymentInfo.mockImplementationOnce(async () => {
      f.api.runtimeVersion.specVersion = registry.createType("u32", 2);
      return registry.createType("RuntimeDispatchInfo", { partialFee: 1, weight: { refTime: 1, proofSize: 0 }, class: "Normal" });
    });
    await expect(f.run()).rejects.toThrow();
  });
  it("keeps a fee lookup error unknown and bounds an unanswered request", async () => {
    const f = fixture(); f.paymentInfo.mockRejectedValueOnce(new Error("offline"));
    await expect(f.run()).rejects.toThrow();
    vi.useFakeTimers(); f.paymentInfo.mockImplementationOnce(() => new Promise(() => undefined));
    const pending = expect(f.run()).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(15_000); await pending;
    expect(f.call.signAsync).not.toHaveBeenCalled();
  });
});
