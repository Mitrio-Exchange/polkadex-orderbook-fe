// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { TypeRegistry } from "@polkadot/types/create";
import { Metadata } from "@polkadot/types";
import metadata from "@polkadot/types-support/metadata/static-substrate";
import { decorateExtrinsics } from "@polkadot/types/metadata/decorate/extrinsics";
import { readSetupReceipt, sendSetupTransaction } from "./setupReceipt";
import { SetupRetry } from "@/lib/account/setupOutcome";
import { afterEach } from "vitest";

const registry = new TypeRegistry();
const hash = `0x${"ab".repeat(32)}`, otherHash = `0x${"cd".repeat(32)}`;
const identity = { callHex: "0x0102", step: "add" as const, main: `0x${"11".repeat(32)}`, proxy: `0x${"22".repeat(32)}`, pallet: "VenueSettlement" };
const event = (index: number, method: string) => ({
  phase: registry.createType("Phase", { ApplyExtrinsic: index }), event: { section: "system", method, data: [registry.createType("DispatchError", { Module: { index: 4, error: "0x01000000" } })] },
});
const fixture = (receiptAt: number | null = 1005, outcome = "ExtrinsicSuccess") => {
  const headers = new Map<number, ReturnType<typeof registry.createType<"Header">>>();
  for (let n = 1000; n <= 1110; n++) headers.set(n, registry.createType("Header", {
    number: n, parentHash: headers.get(n - 1)?.hash.toHex() ?? `0x${"00".repeat(32)}`,
  }));
  const headerFor = (id: unknown) => [...headers.values()].find((h) => h.hash.toHex() === String(id))!;
  const transaction = { hash: registry.createType("Hash", hash), isSigned: true,
    signer: registry.createType("MultiAddress", { Id: identity.main }),
    method: { section: "venueSettlement", method: "addProxy", toHex: () => "0x0102", args: [registry.createType("AccountId", identity.proxy)] } };
  const getBlock = vi.fn(async (id: unknown) => ({ block: { header: headerFor(id), extrinsics:
    Number(headerFor(id).number.toString()) === receiptAt ? [{ hash: registry.createType("Hash", otherHash) }, transaction] : [],
  } }));
  const events = vi.fn(async () => [event(0, "ExtrinsicFailed"), event(1, outcome)]);
  const api = { rpc: { chain: { getBlock,
    getHeader: vi.fn(async (id: unknown) => headerFor(id)),
    getBlockHash: vi.fn(async (n: unknown) => headers.get(Number(String(n)))!.hash),
  } }, at: vi.fn(async () => ({ registry: { findMetaError: () => ({ section: "venueSettlement", name: "TooManyProxies" }) }, query: { system: { events } } })) };
  const read = (history?: unknown, head = 1100) => readSetupReceipt(api as never, headers.get(head)!.hash.toHex(), { hash, beforeBlock: "1000", history, ...identity } as never);
  return { api, headers, headerFor, getBlock, events, read, transaction };
};
describe("resumable finalized setup receipt lookup", () => {
  it("rejects a real SCALE-decoded signed transfer even when its hash and signer match", async () => {
    // Installed Substrate metadata supplies a real, unrelated call shape.
    const r = new TypeRegistry(); const m = new Metadata(r, metadata); r.setMetadata(m);
    const calls = decorateExtrinsics(r, m.asLatest, m.version);
    const transfer = calls.balances.transferAllowDeath ?? calls.balances.transfer;
    const tx = r.createType("Extrinsic", transfer(identity.proxy, 1));
    tx.signFake(identity.main, { genesisHash: otherHash, blockHash: otherHash, nonce: 0,
      runtimeVersion: { specVersion: 1, transactionVersion: 1 } });
    const decoded = r.createType("Extrinsic", tx.toHex());
    expect(decoded.isSigned).toBe(true); expect(decoded.method.section).toBe("balances");
    const f = fixture(1100);
    f.getBlock.mockResolvedValueOnce({ block: { header: f.headers.get(1100)!, extrinsics: [decoded] } } as never);
    await expect(readSetupReceipt(f.api as never, f.headers.get(1100)!.hash.toHex(), {
      hash: decoded.hash.toHex(), beforeBlock: "1000", ...identity,
    })).rejects.toThrow();
    expect(f.events).not.toHaveBeenCalled();
  });
  it.each(["wallet", "call", "unsigned"])("rejects a receipt with a mismatched %s despite its matching hash", async (part) => {
    const f = fixture(1100);
    if (part === "wallet") f.transaction.signer = registry.createType("MultiAddress", { Id: identity.proxy });
    if (part === "call") f.transaction.method.toHex = () => "0x0304";
    if (part === "unsigned") f.transaction.isSigned = false;
    await expect(f.read()).rejects.toThrow();
    expect(f.events).not.toHaveBeenCalled();
  });
  it("finds a receipt older than 32 blocks without scanning the same page again", async () => {
    const f = fixture(); let result = await f.read();
    expect(result).toMatchObject({ receipt: null, history: { headBlock: "1100", floorBlock: "1000", nextBlock: "1084" } });
    expect(f.getBlock).toHaveBeenCalledTimes(16);
    for (let page = 0; page < 6 && !result.receipt; page++) result = await f.read(result.history);
    expect(result.receipt).toBe("success");
    const visited = f.getBlock.mock.calls.map(([id]) => f.headerFor(id).number.toString());
    expect(visited).toHaveLength(96); expect(new Set(visited).size).toBe(96);
    expect(visited.at(-1)).toBe("1005");
    expect(f.api.at).toHaveBeenCalledWith(f.headers.get(1005)!.hash.toHex());
  });
  it("finds an exact finalized failure", async () => {
    expect(await fixture(1099, "ExtrinsicFailed").read()).toMatchObject({ receipt: "failed", reason: "too_many_keys" });
  });
  it("keeps a fully scanned range unknown and later scans only newly finalized history", async () => {
    const f = fixture(null); let result = await f.read(undefined, 1002);
    expect(result).toMatchObject({ receipt: null, history: { nextBlock: "1000", floorBlock: "1000", headBlock: "1002" } });
    f.getBlock.mockClear(); result = await f.read(result.history, 1002);
    expect(result.receipt).toBeNull(); expect(f.getBlock).not.toHaveBeenCalled();
    result = await f.read(result.history, 1005);
    expect(result).toMatchObject({ receipt: null, history: { nextBlock: "1002", floorBlock: "1002", headBlock: "1005" } });
    expect(f.getBlock.mock.calls.map(([id]) => f.headerFor(id).number.toString())).toEqual(["1005", "1004", "1003"]);
  });
  it.each([[event(0, "ExtrinsicSuccess")], [event(1, "ExtrinsicSuccess"), event(1, "ExtrinsicFailed")]])("does not skip a matching transaction with missing or conflicting outcomes", async (...outcomes) => {
    const f = fixture(1100); f.events.mockResolvedValue(outcomes);
    await expect(f.read()).rejects.toThrow();
  });
  it("does not advance through pruned history", async () => {
    const f = fixture(); const result = await f.read();
    f.getBlock.mockRejectedValueOnce(new Error("pruned"));
    await expect(f.read(result.history)).rejects.toThrow();
  });
  it("validates a saved cursor against current finalized history before continuing", async () => {
    const f = fixture(); const result = await f.read(); f.getBlock.mockClear();
    await expect(f.read({ ...result.history, nextHash: otherHash })).rejects.toThrow();
    expect(f.getBlock).not.toHaveBeenCalled();
    await expect(f.read(result.history, 1099)).rejects.toThrow();
  });
  it("rejects a body from the wrong block even if it contains this transaction", async () => {
    const f = fixture(1100);
    f.getBlock.mockResolvedValueOnce({ block: { header: f.headers.get(1099)!, extrinsics: [{ hash: registry.createType("Hash", hash) }] } });
    await expect(f.read()).rejects.toThrow();
  });
  it("refuses an already stopped search before making any RPC", async () => {
    const f = fixture(); const stop = new AbortController(); stop.abort();
    await expect(readSetupReceipt(f.api as never, f.headers.get(1100)!.hash.toHex(), { hash, beforeBlock: "1000", ...identity }, stop.signal)).rejects.toThrow();
    expect(f.api.rpc.chain.getHeader).not.toHaveBeenCalled(); expect(f.getBlock).not.toHaveBeenCalled();
  });
});


describe("watching a submitted setup", () => {
  afterEach(() => vi.useRealTimers());
  const failure = registry.createType("DispatchError", { Module: { index: 4, error: "0x01000000" } });
  const fixture = () => {
    let callback: (result: unknown) => void = () => {};
    const stop = vi.fn();
    const send = vi.fn(async (cb) => { callback = cb; return stop; });
    const signed = { send, registry: { findMetaError: () => ({ section: "venueSettlement", name: "TooManyProxies" }) } };
    const outcome = sendSetupTransaction(signed as never, "VenueSettlement");
    return { send, stop, outcome, emit: (result: unknown) => callback(result) };
  };
  it("ignores an in-block refusal that is retracted, and waits for finalization", async () => {
    const f = fixture(); const settled = vi.fn(); f.outcome.then(settled);
    f.emit({ status: registry.createType("ExtrinsicStatus", { InBlock: hash }), dispatchError: failure, events: [] });
    await Promise.resolve(); expect(settled).not.toHaveBeenCalled(); expect(f.stop).not.toHaveBeenCalled();
    f.emit({ status: registry.createType("ExtrinsicStatus", { Finalized: otherHash }), events: [] });
    await expect(f.outcome).resolves.toBeUndefined(); expect(f.stop).toHaveBeenCalledTimes(1);
  });
  it("only a finalized refusal creates permission to review again", async () => {
    const f = fixture(); const check = expect(f.outcome).rejects.toBeInstanceOf(SetupRetry);
    f.emit({ status: registry.createType("ExtrinsicStatus", { Finalized: hash }), dispatchError: failure, events: [] });
    await check; expect(f.stop).toHaveBeenCalledTimes(1);
  });
  it("reads a finalized system failure when the callback omits dispatchError", async () => {
    const f = fixture(); const check = expect(f.outcome).rejects.toMatchObject({ reason: "too_many_keys" });
    f.emit({ status: registry.createType("ExtrinsicStatus", { Finalized: hash }), events: [event(0, "ExtrinsicFailed")] });
    await check;
  });
  it("bounds a silent watch, unsubscribes, and ignores a late refusal", async () => {
    vi.useFakeTimers(); const f = fixture();
    const check = expect(f.outcome).rejects.toMatchObject({ reason: "setup_pending" });
    await vi.advanceTimersByTimeAsync(45_000); await check;
    expect(f.stop).toHaveBeenCalledTimes(1); expect(f.send).toHaveBeenCalledTimes(1);
    f.emit({ status: registry.createType("ExtrinsicStatus", { Finalized: hash }), dispatchError: failure, events: [] });
    expect(f.stop).toHaveBeenCalledTimes(1);
  });
  it("unsubscribes when a synchronous result arrives before the subscription handle", async () => {
    const stop = vi.fn();
    const send = vi.fn(async (cb) => { cb({ status: { isFinalized: true }, events: [] }); return stop; });
    await sendSetupTransaction({ send } as never, "VenueSettlement");
    await Promise.resolve(); expect(stop).toHaveBeenCalledTimes(1);
  });
  it("never turns a transport exception into a finalized failure", async () => {
    const error = new Error("offline");
    await expect(sendSetupTransaction({ send: async () => { throw error; } } as never, "VenueSettlement")).rejects.toBe(error);
    expect(error).not.toBeInstanceOf(SetupRetry);
  });
});
