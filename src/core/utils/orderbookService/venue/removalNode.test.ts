// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { TypeRegistry } from "@polkadot/types/create";
import { createRemovalNodeReader } from "./removalNode";
import { createDeviceRemoval } from "@/lib/account/deviceRemoval";
import { encodeRemovalRecovery } from "@/lib/account/removalRecoveryFile";
import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";

const config = { genesisHash: `0x${"33".repeat(32)}`, venueId: 0, pallet: "VenueSettlement" };
const main = `0x${"11".repeat(32)}`, proxy = `0x${"22".repeat(32)}`, hash = `0x${"ab".repeat(32)}`;
const fixture = async () => {
  const r = new TypeRegistry(); r.register({ TestAccount: { proxies: "Vec<AccountId>" }, TestOwner: { main: "AccountId" } });
  const headers = new Map<number, ReturnType<typeof r.createType<"Header">>>();
  for (let n = 1000; n <= 1100; n++) headers.set(n, r.createType("Header", { number: n, parentHash: headers.get(n - 1)?.hash.toHex() }));
  const headerFor = (id: unknown) => [...headers.values()].find((h) => h.hash.toHex() === String(id))!;
  const accounts = vi.fn(async () => r.createType("Option<TestAccount>", { proxies: [proxy] }));
  const owner = vi.fn(async () => r.createType("Option<TestOwner>", { main }));
  const at = { query: { venueSettlement: { accounts, proxyOwner: owner }, system: { events: vi.fn() } },
    consts: { venueSettlement: { venueId: r.createType("u32", 0) } } };
  const api = { isReady: Promise.resolve(), genesisHash: r.createType("Hash", config.genesisHash),
    at: vi.fn(async () => at), rpc: { chain: {
      getFinalizedHead: vi.fn(async () => headers.get(1100)!.hash),
      getHeader: vi.fn(async (id: unknown) => headerFor(id)),
      getBlockHash: vi.fn(async (n: unknown) => headers.get(Number(String(n)))!.hash),
      getBlock: vi.fn(async (id: unknown) => ({ block: { header: headerFor(id), extrinsics: [] } })),
    } } };
  const records = new Map<string, string>();
  const storage = { getItem: (k: string) => records.get(k) ?? null, setItem: (k: string, v: string) => { records.set(k, v); }, removeItem: (k: string) => { records.delete(k); } } as Storage;
  const lock = async <R,>(_key: string, action: () => Promise<R>) => action();
  const controller = createDeviceRemoval({ config, main, storage, lock, read: vi.fn(), prepare: vi.fn() });
  await controller.restore(encodeRemovalRecovery({ version: 1, main, proxy, hash, beforeBlock: "1000", createdAt: 1, state: "pending", observedBlock: null }, config));
  const disconnect = vi.fn(async () => undefined);
  const connect = vi.fn(() => ({ ready: Promise.resolve(api as never), disconnect }));
  const stop = new AbortController();
  const reader = () => createRemovalNodeReader({ config, main, url: "wss://node.test", signal: stop.signal, connect, storage, lock });
  return { r, api, at, accounts, owner, records, controller, connect, disconnect, stop, reader };
};
afterEach(() => vi.useRealTimers());
describe("an isolated node for saved removal checks", () => {
  it("connects only on an explicit check, reuses it across pages, and closes it once", async () => {
    const f = await fixture(); const reader = f.reader();
    expect(f.connect).not.toHaveBeenCalled();
    expect(await reader.check(hash)).toMatchObject({ state: "pending", history: { nextBlock: "1084" } });
    expect(await reader.check(hash)).toMatchObject({ state: "pending", history: { nextBlock: "1068" } });
    expect(f.connect).toHaveBeenCalledTimes(1); expect(f.api.rpc.chain.getBlock).toHaveBeenCalledTimes(32);
    await reader.close(); await reader.close(); expect(f.disconnect).toHaveBeenCalledTimes(1);
    await expect(reader.check(hash)).rejects.toThrow();
    expect(f.connect).toHaveBeenCalledTimes(1);
  });
  it.each(["chain", "venue", "pallet"])("refuses a mismatched %s before sending account details", async (kind) => {
    const f = await fixture();
    if (kind === "chain") f.api.genesisHash = f.r.createType("Hash", hash);
    if (kind === "venue") f.at.consts.venueSettlement.venueId = f.r.createType("u32", 1);
    if (kind === "pallet") delete (f.at.query as Record<string, unknown>).venueSettlement;
    const reader = f.reader();
    await expect(reader.check(hash)).rejects.toThrow(); await reader.close();
    expect(f.accounts).not.toHaveBeenCalled(); expect(f.owner).not.toHaveBeenCalled();
    expect(f.controller.read()?.history).toBeUndefined();
    expect(f.disconnect).toHaveBeenCalledTimes(1);
  });
  it("does not connect for an absent request", async () => {
    const f = await fixture(); f.records.clear(); const reader = f.reader();
    await expect(reader.check(hash)).rejects.toThrow(); await reader.close();
    expect(f.connect).not.toHaveBeenCalled();
  });
  it("rejects a stalled connection within the read budget and ignores late readiness", async () => {
    const f = await fixture(); let ready!: (api: never) => void;
    f.connect.mockReturnValue({ ready: new Promise((resolve) => { ready = resolve; }), disconnect: f.disconnect });
    vi.useFakeTimers(); const reader = f.reader();
    const result = expect(reader.check(hash)).rejects.toThrow(T.nodeTimeout);
    await vi.advanceTimersByTimeAsync(15_000); await result; await reader.close();
    ready(f.api as never); await Promise.resolve(); await Promise.resolve();
    expect(f.api.rpc.chain.getFinalizedHead).not.toHaveBeenCalled(); expect(f.accounts).not.toHaveBeenCalled();
    expect(f.disconnect).toHaveBeenCalledTimes(1); expect(f.controller.read()?.history).toBeUndefined();
  });
  it("stops during connection setup and prevents late account reads", async () => {
    const f = await fixture(); let ready!: (api: never) => void;
    f.connect.mockReturnValue({ ready: new Promise((resolve) => { ready = resolve; }), disconnect: f.disconnect });
    const reader = f.reader(); const pending = reader.check(hash); const rejected = expect(pending).rejects.toThrow();
    await vi.waitFor(() => expect(f.connect).toHaveBeenCalled()); f.stop.abort(); await rejected; await reader.close();
    ready(f.api as never); await Promise.resolve(); await Promise.resolve();
    expect(f.accounts).not.toHaveBeenCalled(); expect(f.disconnect).toHaveBeenCalledTimes(1);
  });
  it("keeps the request and prior progress when a new node disagrees with its saved history", async () => {
    const f = await fixture(); const first = f.reader(); await first.check(hash); await first.close();
    const prior = f.controller.read(); f.api.rpc.chain.getBlockHash.mockResolvedValue(f.r.createType("Hash", hash));
    const second = f.reader(); await expect(second.check(hash)).rejects.toThrow(); await second.close();
    expect(f.controller.read()).toEqual(prior); expect(f.disconnect).toHaveBeenCalledTimes(2);
  });
  it("does not expose a node error that may contain a private endpoint", async () => {
    const f = await fixture(); f.connect.mockImplementation(() => { throw new Error("wss://private.test/secret-token"); });
    const reader = f.reader(); await expect(reader.check(hash)).rejects.toThrow(T.nodeFailed); await reader.close();
    expect(f.controller.read()?.state).toBe("pending");
  });
  it("reports a synchronous close failure without exposing the endpoint", async () => {
    const f = await fixture(); const reader = f.reader(); await reader.check(hash);
    f.disconnect.mockImplementation(() => { throw new Error("wss://private.test/secret-token"); });
    await expect(reader.close()).rejects.toThrow(T.nodeClose);
    await expect(reader.close()).rejects.toThrow(T.nodeClose);
    expect(f.disconnect).toHaveBeenCalledTimes(1);
    expect(f.controller.read()).toMatchObject({ state: "pending", history: { nextBlock: "1084" } });
  });
});
