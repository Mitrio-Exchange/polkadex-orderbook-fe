// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { encodeAddress, decodeAddress } from "@polkadot/util-crypto";
import { createDepositRecovery, withDepositLock } from "./depositRecovery";

const main = `0x${"11".repeat(32)}`, hash = `0x${"aa".repeat(32)}`, blockHash = `0x${"bb".repeat(32)}`;
const config = { genesisHash: `0x${"33".repeat(32)}`, venueId: 0, pallet: "VenueSettlement" };
const request = { hash, beforeBlock: "1000", beforeHash: blockHash, assetId: "local:7", units: "2500001", decimals: 6, ticker: "VQ" };
const unknown = { state: "unknown" as const, hash };
const finalized = { state: "finalized" as const, hash, blockHash, ingressNonce: "41" };
function fixture() {
  const data = new Map<string, string>();
  const storage = { getItem: vi.fn((key: string) => data.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => { data.set(key, value); }), removeItem: vi.fn((key: string) => { data.delete(key); }) };
  const readChain = vi.fn(async () => ({ outcome: unknown }));
  let held = false;
  const lock = async <T,>(_key: string, action: () => Promise<T>) => {
    if (held) throw Error("other tab"); held = true;
    try { return await action(); } finally { held = false; }
  };
  const make = (owner = main, settings = config) => createDepositRecovery({ main: owner, config: settings, storage: storage as never, lock, lookup: readChain });
  const send = vi.fn(async () => unknown);
  const prepare = vi.fn(async () => ({ ...request, send }));
  return { data, storage, readChain, make, send, prepare };
}
afterEach(() => vi.unstubAllGlobals());
it("saves public identity before sending and blocks another deposit after reload", async () => {
  const f = fixture(); const a = f.make();
  f.send.mockImplementation(async () => { expect(f.make().read()).toMatchObject({ ...request, main, outcome: unknown }); return unknown; });
  expect(await a.start(f.prepare)).toEqual(unknown);
  const reload = f.make(encodeAddress(decodeAddress(main), 88));
  expect(reload.read()).toMatchObject({ hash });
  await expect(reload.start(f.prepare)).rejects.toThrow();
  expect(f.prepare).toHaveBeenCalledOnce(); expect(f.send).toHaveBeenCalledOnce();
  await expect(reload.acknowledge(hash)).rejects.toThrow();
});
it("does not save signed bytes or arbitrary prepare fields", async () => {
  const f = fixture(); await f.make().start(async () => ({ ...request, send: f.send, signature: "secret", signer: "secret", signedBytes: "secret" }));
  expect([...f.data.values()].join()).not.toContain("secret");
});
it("does not sign when storage is blocked and does not broadcast when saving silently fails", async () => {
  const f = fixture(); f.storage.setItem.mockImplementationOnce(() => { throw Error("quota"); });
  await expect(f.make().start(f.prepare)).rejects.toThrow(); expect(f.prepare).not.toHaveBeenCalled();
  f.prepare.mockImplementationOnce(async () => { f.storage.setItem.mockImplementation(() => undefined); return { ...request, send: f.send }; });
  await expect(f.make().start(f.prepare)).rejects.toThrow(); expect(f.send).not.toHaveBeenCalled();
});
it("never turns a failed post-send save into a safe retry", async () => {
  const f = fixture(); f.send.mockImplementation(async () => { f.storage.setItem.mockImplementation(() => { throw Error("quota"); }); return finalized as never; });
  expect(await f.make().start(f.prepare)).toEqual(unknown);
  expect(f.make().read()?.outcome.state).toBe("unknown");
  await expect(f.make().start(f.prepare)).rejects.toThrow();
});
it("holds the shared lock before the wallet and rejects a simultaneous tab", async () => {
  const f = fixture(); let finish!: () => void;
  f.prepare.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve({ ...request, send: f.send }); }));
  const first = f.make().start(f.prepare);
  await expect(f.make().start(f.prepare)).rejects.toThrow("other tab");
  finish(); await first; expect(f.send).toHaveBeenCalledOnce();
});
it("a late preparation cannot send after its initiating page changed", async () => {
  const f = fixture(); let live = true;
  f.prepare.mockImplementationOnce(async () => { live = false; return { ...request, send: f.send }; });
  await expect(f.make().start(f.prepare, () => live)).rejects.toThrow();
  expect(f.send).not.toHaveBeenCalled(); expect(f.make().read()).toBeNull();
});
it("keeps wallet, chain, venue and pallet journals separate", async () => {
  const f = fixture(); await f.make().start(f.prepare);
  for (const other of [f.make(`0x${"22".repeat(32)}`), f.make(main, { ...config, venueId: 1 }),
    f.make(main, { ...config, genesisHash: blockHash }), f.make(main, { ...config, pallet: "VenueSettlement2" })]) expect(other.read()).toBeNull();
});
it("uses one lock and journal for two spellings of the same runtime pallet", async () => {
  const f = fixture(); await f.make().start(f.prepare);
  const same = f.make(main, { ...config, pallet: "venueSettlement" });
  expect(same.read()?.hash).toBe(hash); await expect(same.start(f.prepare)).rejects.toThrow();
});
it.each(["history", "units", "decimals", "hash", "outcome"])("rejects corrupted %s instead of clearing protection", async field => {
  const f = fixture(); const a = f.make(); await a.start(f.prepare);
  const saved = JSON.parse(f.data.get(a.key)!);
  saved[field] = field === "units" ? (1n << 128n).toString() : field === "decimals" ? 39 : null;
  f.data.set(a.key, JSON.stringify(saved)); expect(() => a.read()).toThrow();
});
it.each(["bad json", "{\"version\":9}"])("blocks unreadable records instead of treating them as empty: %s", async text => {
  const f = fixture(); const a = f.make(); f.data.set(a.key, text);
  expect(() => a.read()).toThrow(); await expect(a.start(f.prepare)).rejects.toThrow(); expect(f.prepare).not.toHaveBeenCalled();
});
it("saves read-only search progress, then clears only an observed result on explicit acknowledgement", async () => {
  const f = fixture(); const a = f.make(); await a.start(f.prepare);
  const history = { floorBlock: "1000", headBlock: "1100", headHash: blockHash, nextBlock: "1084", nextHash: blockHash };
  f.readChain.mockResolvedValueOnce({ outcome: unknown, history } as never);
  await a.check(hash); expect(f.make().read()?.history).toEqual(history);
  f.readChain.mockResolvedValueOnce({ outcome: finalized } as never);
  expect((await f.make().check(hash)).outcome).toEqual(finalized);
  expect(f.send).toHaveBeenCalledOnce(); await a.acknowledge(hash); expect(a.read()).toBeNull();
});
it("a stopped read cannot write a late result or erase the saved reference", async () => {
  const f = fixture(); const a = f.make(); await a.start(f.prepare);
  const stop = new AbortController(); f.readChain.mockImplementationOnce(async () => { stop.abort(); return { outcome: finalized } as never; });
  await expect(a.check(hash, stop.signal)).rejects.toThrow(); expect(a.read()?.outcome).toEqual(unknown);
});
it("requires browser coordination for writes, without a localStorage-lock fallback", async () => {
  vi.stubGlobal("navigator", {}); const action = vi.fn();
  await expect(withDepositLock("test", action)).rejects.toThrow(); expect(action).not.toHaveBeenCalled();
  vi.stubGlobal("navigator", { locks: { request: async (_key: string, options: unknown, callback: (lock: unknown) => unknown) => {
    expect(options).toEqual({ mode: "exclusive", ifAvailable: true }); return callback(null);
  } } });
  await expect(withDepositLock("test", action)).rejects.toThrow(); expect(action).not.toHaveBeenCalled();
});
it("moves a public reference to another origin as unknown, without replaying or trusting old results", async () => {
  const first = fixture(); first.send.mockResolvedValueOnce(finalized as never);
  await first.make().start(first.prepare);
  const text = first.make().exportFile(hash);
  const second = fixture(); const target = second.make();
  const restored = await target.restore(text);
  expect(restored).toMatchObject({ ...request, outcome: unknown, imported: true });
  expect(restored.history).toBeUndefined(); expect(second.readChain).not.toHaveBeenCalled();
  expect(second.send).not.toHaveBeenCalled(); expect(second.prepare).not.toHaveBeenCalled();
  await expect(target.start(second.prepare)).rejects.toThrow();
  await expect(target.acknowledge(hash)).rejects.toThrow();
  second.readChain.mockResolvedValueOnce({ outcome: finalized } as never);
  expect((await target.check(hash)).outcome).toEqual(finalized);
  expect(second.make().read()?.imported).toBe(true);
  await target.acknowledge(hash); expect(target.read()).toBeNull();
});
it("never replaces an existing, known, or unreadable record with a file", async () => {
  const f = fixture(); await f.make().start(f.prepare); const text = f.make().exportFile(hash);
  for (const existing of [f.make().read(), { ...f.make().read(), outcome: finalized }, "broken"]) {
    const stored = typeof existing === "string" ? existing : JSON.stringify(existing);
    f.data.set(f.make().key, stored);
    await expect(f.make().restore(text)).rejects.toThrow(); expect(f.data.get(f.make().key)).toBe(stored);
  }
});
it("rejects wrong context and failed storage without calling the network", async () => {
  const source = fixture(); await source.make().start(source.prepare); const text = source.make().exportFile(hash);
  const f = fixture(); await expect(f.make(main, { ...config, venueId: 1 }).restore(text)).rejects.toThrow();
  f.storage.setItem.mockImplementation(() => undefined);
  await expect(f.make().restore(text)).rejects.toThrow(); expect(f.make().read()).toBeNull();
  expect(f.readChain).not.toHaveBeenCalled();
});
it("shares the send lock and cancels a late import before writing", async () => {
  const f = fixture(); await f.make().start(f.prepare); const text = f.make().exportFile(hash); f.data.clear();
  let finish!: () => void;
  f.prepare.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve({ ...request, send: f.send }); }));
  const sending = f.make().start(f.prepare);
  await expect(f.make().restore(text)).rejects.toThrow("other tab"); finish(); await sending;
  f.data.clear(); const stop = new AbortController();
  const late = createDepositRecovery({ main, config, storage: f.storage as never, lookup: f.readChain,
    lock: async (_key, action) => { stop.abort(); return action(); } });
  await expect(late.restore(text, stop.signal)).rejects.toThrow(); expect(late.read()).toBeNull();
});
it("remembers after a reload why the network refused a transfer, and drops a reason it does not know", async () => {
  const f = fixture(); f.send.mockResolvedValueOnce({ state: "failed", hash: request.hash, why: "halted" } as never);
  await f.make().start(f.prepare);
  expect(f.make().read()?.outcome).toEqual({ state: "failed", hash: request.hash, why: "halted" });
  const [key, text] = [...f.data.entries()][0];
  f.data.set(key, text.replace('"halted"', '"because"'));
  expect(f.make().read()?.outcome).toEqual({ state: "failed", hash: request.hash });
});
