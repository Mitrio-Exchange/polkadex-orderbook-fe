// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { TypeRegistry } from "@polkadot/types/create";
import { readRemovalReceipt } from "./removalReceipt";
const registry = new TypeRegistry();
const hash = `0x${"ab".repeat(32)}`;
const otherHash = `0x${"cd".repeat(32)}`;
const event = (index: number, method: string) => ({
  phase: registry.createType("Phase", { ApplyExtrinsic: index }),
  event: { section: "system", method },
});
const fixture = () => {
  const getBlock = vi.fn(async (id) => ({ block: {
    header: registry.createType("Header", { number: id === "head" ? 1002 : 1001, parentHash: `0x${"12".repeat(32)}` }),
    extrinsics: id === "head" ? [{ hash: registry.createType("Hash", otherHash) }] : [
      { hash: registry.createType("Hash", otherHash) }, { hash: registry.createType("Hash", hash) },
    ],
  } }));
  const events = vi.fn(async () => [event(0, "ExtrinsicFailed"), event(1, "ExtrinsicSuccess")]);
  const api = { rpc: { chain: { getBlock } }, at: vi.fn(async () => ({ query: { system: { events } } })) };
  return { api, getBlock, events, read: () => readRemovalReceipt(api as never, "head", { hash, beforeBlock: "1000" }) };
};
describe("exact finalized removal receipt lookup", () => {
  it("walks only finalized ancestry and matches both transaction hash and event phase", async () => {
    const { api, getBlock, read } = fixture();
    expect(await read()).toBe("success");
    expect(getBlock.mock.calls.map(([h]) => String(h))).toEqual(["head", `0x${"12".repeat(32)}`]);
    expect(api.at).toHaveBeenCalledTimes(1);
  });
  it("finds a finalized failure after reopening", async () => {
    const { events, read } = fixture();
    events.mockResolvedValue([event(1, "ExtrinsicFailed")]);
    expect(await read()).toBe("failed");
  });
  it("never borrows success from a neighboring transaction", async () => {
    const { events, read } = fixture();
    events.mockResolvedValue([event(0, "ExtrinsicSuccess")]);
    expect(await read()).toBeNull();
  });
  it("stops after 32 blocks without calling a missing receipt a failure", async () => {
    const { getBlock, read } = fixture();
    getBlock.mockImplementation(async () => ({ block: { header: registry.createType("Header", { number: 2000 - getBlock.mock.calls.length, parentHash: `0x${"12".repeat(32)}` }), extrinsics: [] } }));
    expect(await read()).toBeNull();
    expect(getBlock).toHaveBeenCalledTimes(32);
  });
  it("keeps a pruned history read as an error", async () => {
    const { getBlock, read } = fixture();
    getBlock.mockRejectedValue(new Error("pruned"));
    await expect(read()).rejects.toThrow("pruned");
  });
});
