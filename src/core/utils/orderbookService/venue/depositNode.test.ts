// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { TypeRegistry } from "@polkadot/types/create";
import { createDepositNodeReader, DEPOSIT_NODE_CLOSE_TIMEOUT, DEPOSIT_NODE_TIMEOUT } from "./depositNode";
import { createDepositRecovery } from "@/lib/wallet/depositRecovery";
import { DEPOSIT_RECOVERY as T } from "@/copy/depositRecovery";

const main = `0x${"11".repeat(32)}`, hash = `0x${"aa".repeat(32)}`;
const config = { genesisHash: `0x${"33".repeat(32)}`, venueId: 0, pallet: "VenueSettlement" };
async function fixture() {
  const r = new TypeRegistry();
  const headers = new Map<number, ReturnType<typeof r.createType<"Header">>>();
  for (let n = 1000; n <= 1100; n++) headers.set(n, r.createType("Header", { number: n, parentHash: headers.get(n - 1)?.hash.toHex() }));
  const headerFor = (id: unknown) => [...headers.values()].find(h => h.hash.toHex() === String(id))!;
  const at = { consts: { venueSettlement: { venueId: r.createType("u32", 0) } }, query: { system: { events: vi.fn() } } };
  const api = { isReady: Promise.resolve(), genesisHash: r.createType("Hash", config.genesisHash), at: vi.fn(async () => at),
    rpc: { chain: { getFinalizedHead: vi.fn(async () => headers.get(1100)!.hash), getHeader: vi.fn(async (id: unknown) => headerFor(id)),
      getBlockHash: vi.fn(async (n: unknown) => headers.get(Number(String(n)))!.hash),
      getBlock: vi.fn(async (id: unknown) => ({ block: { header: headerFor(id), extrinsics: [] } })) } } };
  const data = new Map<string, string>();
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); }, removeItem: (k: string) => { data.delete(k); } } as Storage;
  let held = false;
  const lock = async <R,>(_key: string, action: () => Promise<R>) => {
    if (held) throw Error("other tab"); held = true; try { return await action(); } finally { held = false; }
  };
  const controller = createDepositRecovery({ main, config, storage, lock, lookup: vi.fn() });
  const send = vi.fn(async () => ({ state: "unknown" as const, hash }));
  await controller.start(async () => ({ hash, beforeHash: headers.get(1000)!.hash.toHex(), beforeBlock: "1000", assetId: "local:7", units: "2500001", decimals: 6, ticker: "VQ", send }));
  const disconnect = vi.fn(async () => undefined);
  const connect = vi.fn(() => ({ ready: Promise.resolve(api as never), disconnect }));
  const stop = new AbortController();
  const reader = () => createDepositNodeReader({ main, config, url: "wss://node.test/private?key=secret", signal: stop.signal, storage, lock, connect });
  return { r, api, at, headers, data, storage, lock, controller, send, disconnect, connect, stop, reader };
}
afterEach(() => vi.useRealTimers());
it("opens only on check, shares the journal across pages, and closes once without replay or persisting URLs", async () => {
  const f = await fixture(); const reader = f.reader(); expect(f.connect).not.toHaveBeenCalled();
  expect(Object.keys(reader).sort()).toEqual(["check", "close"]);
  expect(await reader.check(hash)).toMatchObject({ outcome: { state: "unknown" }, history: { nextBlock: "1084" } });
  expect(await reader.check(hash)).toMatchObject({ history: { nextBlock: "1068" } });
  expect(f.connect).toHaveBeenCalledOnce(); expect(f.api.rpc.chain.getBlock).toHaveBeenCalledTimes(32);
  expect(f.send).toHaveBeenCalledOnce(); expect([...f.data.values()].join()).not.toContain("secret");
  expect(f.controller.exportFile(hash)).not.toContain("node.test");
  await reader.close(); await reader.close(); expect(f.disconnect).toHaveBeenCalledOnce();
  await expect(reader.check(hash)).rejects.toThrow();
});
it.each(["chain", "venue", "missing pallet"])("rejects %s before history reads and leaves the record unchanged", async kind => {
  const f = await fixture(); const prior = f.controller.read();
  if (kind === "chain") f.api.genesisHash = f.r.createType("Hash", hash);
  if (kind === "venue") f.at.consts.venueSettlement.venueId = f.r.createType("u32", 1);
  if (kind === "missing pallet") delete (f.at.consts as Record<string, unknown>).venueSettlement;
  const reader = f.reader(); await expect(reader.check(hash)).rejects.toThrow(T.readNetwork); await reader.close();
  expect(f.api.rpc.chain.getBlock).not.toHaveBeenCalled(); expect(f.controller.read()).toEqual(prior);
});
it("does not connect for a missing or unreadable record", async () => {
  const f = await fixture(); f.data.clear(); const reader = f.reader();
  await expect(reader.check(hash)).rejects.toThrow();
  f.data.set(f.controller.key, "broken"); await expect(reader.check(hash)).rejects.toThrow();
  await reader.close(); expect(f.connect).not.toHaveBeenCalled();
});
it("rejects a stalled connection within the page budget and ignores late readiness", async () => {
  const f = await fixture(); let ready!: (api: never) => void;
  f.connect.mockReturnValue({ ready: new Promise(resolve => { ready = resolve; }), disconnect: f.disconnect });
  vi.useFakeTimers(); const reader = f.reader(); const pending = expect(reader.check(hash)).rejects.toThrow(T.nodeTimeout);
  await vi.advanceTimersByTimeAsync(DEPOSIT_NODE_TIMEOUT); await pending; await reader.close();
  ready(f.api as never); await Promise.resolve(); await Promise.resolve();
  expect(f.api.rpc.chain.getFinalizedHead).not.toHaveBeenCalled(); expect(f.controller.read()?.history).toBeUndefined();
  expect(f.disconnect).toHaveBeenCalledOnce();
});
it("stops a pending block read without writing a late cursor or keeping the journal lock", async () => {
  const f = await fixture(); let finish!: (block: never) => void;
  f.api.rpc.chain.getBlock.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const reader = f.reader(); const pending = expect(reader.check(hash)).rejects.toThrow();
  await vi.waitFor(() => expect(f.api.rpc.chain.getBlock).toHaveBeenCalled()); f.stop.abort(); await pending; await reader.close();
  finish({ block: { header: f.headers.get(1100)!, extrinsics: [] } } as never);
  await Promise.resolve(); await Promise.resolve();
  expect(f.controller.read()?.history).toBeUndefined(); expect(f.api.rpc.chain.getBlock).toHaveBeenCalledOnce();
  const next = createDepositNodeReader({ main, config, url: "wss://node.test", signal: new AbortController().signal,
    connect: f.connect, storage: f.storage, lock: f.lock });
  expect(await next.check(hash)).toMatchObject({ history: { nextBlock: "1084" } });
  await next.close(); expect(f.disconnect).toHaveBeenCalledTimes(2);
});
it("releases the journal lock on Stop even if connection readiness never resolves", async () => {
  const f = await fixture(); f.connect.mockReturnValueOnce({ ready: new Promise(() => undefined), disconnect: f.disconnect });
  const reader = f.reader(); const pending = expect(reader.check(hash)).rejects.toThrow();
  await vi.waitFor(() => expect(f.connect).toHaveBeenCalled()); f.stop.abort(); await pending; await reader.close();
  const next = createDepositNodeReader({ main, config, url: "wss://node.test", signal: new AbortController().signal,
    connect: f.connect, storage: f.storage, lock: f.lock });
  expect(await next.check(hash)).toMatchObject({ history: { nextBlock: "1084" } });
  await next.close(); expect(f.connect).toHaveBeenCalledTimes(2); expect(f.disconnect).toHaveBeenCalledTimes(2);
});
it("keeps prior progress when a node has conflicting or pruned history", async () => {
  const f = await fixture(); const first = f.reader(); await first.check(hash); await first.close(); const prior = f.controller.read();
  f.api.rpc.chain.getBlockHash.mockResolvedValueOnce(f.r.createType("Hash", hash));
  const second = f.reader(); await expect(second.check(hash)).rejects.toThrow();
  f.api.rpc.chain.getBlock.mockRejectedValueOnce(Error("pruned")); await expect(second.check(hash)).rejects.toThrow();
  await second.close(); expect(f.controller.read()).toEqual(prior);
});
it("reports transport and cleanup failures with plain messages, without exposing endpoint secrets", async () => {
  const f = await fixture(); f.api.rpc.chain.getBlock.mockRejectedValueOnce(Error("wss://node.test/private?key=secret"));
  const reader = f.reader(); await expect(reader.check(hash)).rejects.toThrow(T.nodeFailed);
  f.disconnect.mockImplementation(() => { throw Error("secret"); });
  await expect(reader.close()).rejects.toThrow(T.nodeClose); await expect(reader.close()).rejects.toThrow(T.nodeClose);
  expect(f.disconnect).toHaveBeenCalledOnce(); expect(f.controller.read()?.outcome.state).toBe("unknown");
});
it("bounds a hung disconnect while preserving the saved cursor", async () => {
  const f = await fixture(); const reader = f.reader(); await reader.check(hash);
  f.disconnect.mockReturnValue(new Promise(() => undefined)); vi.useFakeTimers();
  const closing = expect(reader.close()).rejects.toThrow(T.nodeClose);
  await vi.advanceTimersByTimeAsync(DEPOSIT_NODE_CLOSE_TIMEOUT); await closing;
  expect(f.controller.read()?.history?.nextBlock).toBe("1084"); expect(f.disconnect).toHaveBeenCalledOnce();
});
