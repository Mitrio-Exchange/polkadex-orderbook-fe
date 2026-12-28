// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { TypeRegistry } from "@polkadot/types/create";
import { readDepositReceipt, readDepositAnchor } from "./depositRecovery";
import { createVenueService } from "./service";
import { encodeAddress, decodeAddress } from "@polkadot/util-crypto";
const connection = vi.hoisted(() => ({ api: undefined as unknown, custom: vi.fn() }));
vi.mock("./chain", async actual => ({ ...(await actual<Record<string, unknown>>()), chainConnection: () => connection.api }));
vi.mock("./recoveryNodeConnection", async actual => ({ ...(await actual<Record<string, unknown>>()), connectRecoveryNode: connection.custom }));

const registry = new TypeRegistry(); registry.register({ DepositAsset: { _enum: { Native: "Null", Local: "u128" } } });
const main = `0x${"11".repeat(32)}`, hash = `0x${"aa".repeat(32)}`;
const config = { genesisHash: `0x${"33".repeat(32)}`, venueId: 0, pallet: "VenueSettlement" };
function fixture(found: number | null = 1005) {
  const headers = new Map<number, ReturnType<typeof registry.createType<"Header">>>();
  for (let n = 1000; n <= 1110; n++) headers.set(n, registry.createType("Header", { number: n,
    parentHash: headers.get(n - 1)?.hash.toHex() ?? `0x${"00".repeat(32)}` }));
  const headerFor = (id: unknown) => [...headers.values()].find(h => h.hash.toHex() === String(id))!;
  const asset = registry.createType("DepositAsset", { Local: "7" });
  const tx = { hash: registry.createType("Hash", hash), isSigned: true, signer: registry.createType("MultiAddress", { Id: main }),
    method: { section: "venueSettlement", method: "deposit", args: [asset, registry.createType("u128", "2500001")] } };
  const event = (section: string, method: string, data: unknown[] = [], index = 1) => ({ phase: registry.createType("Phase", { ApplyExtrinsic: index }), event: { section, method, data } });
  const events = vi.fn(async () => [event("system", "ExtrinsicSuccess"),
    event("venueSettlement", "Deposited", [registry.createType("AccountId", main), asset, registry.createType("u128", "2500001"), registry.createType("u64", "41")])]);
  let head = 1100;
  const api = { isReady: Promise.resolve(), genesisHash: registry.createType("Hash", config.genesisHash),
    rpc: { chain: {
      getFinalizedHead: vi.fn(async () => headers.get(head)!.hash), getHeader: vi.fn(async (id: unknown) => headerFor(id)),
      getBlockHash: vi.fn(async (n: unknown) => headers.get(Number(String(n)))!.hash),
      getBlock: vi.fn(async (id: unknown) => ({ block: { header: headerFor(id),
        extrinsics: Number(headerFor(id).number.toString()) === found ? [{ hash: registry.createType("Hash", config.genesisHash) }, tx] : [] } })),
    } }, at: vi.fn(async () => ({ consts: { venueSettlement: { venueId: registry.createType("u32", 0) } }, query: { system: { events } } })) };
  const attempt = { version: 1 as const, main, hash, assetId: "local:7", units: "2500001", decimals: 6, ticker: "VQ", createdAt: 1,
    beforeBlock: "1000", beforeHash: headers.get(1000)!.hash.toHex(), outcome: { state: "unknown" as const, hash } };
  const read = (history?: unknown) => readDepositReceipt(api as never, config, { ...attempt, history } as never);
  return { api, headers, events, tx, event, attempt, read, setHead: (n: number) => { head = n; } };
}
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
it("the real service saves before broadcast and recovers through chain history after reconstruction", async () => {
  const f = fixture(1100); connection.api = f.api;
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v), removeItem: (k: string) => data.delete(k) });
  vi.stubGlobal("navigator", { locks: { request: async (_key: string, _options: unknown, action: (lock: unknown) => unknown) => action({}) } });
  const service = () => createVenueService({ config: { ...config, gatewayUrl: "https://node.invalid", wsUrl: "wss://node.invalid", rpcUrl: "wss://rpc.invalid",
    nativeAssetId: "native", nativeSymbol: "UNIT", nativeDecimals: 12 } });
  const send = vi.fn(async () => { expect(service().depositRecovery(main).read()?.hash).toBe(hash); throw Error("reply lost"); });
  await service().depositRecovery(main).start(async () => ({ ...f.attempt, send }));
  const restored = service().depositRecovery(main);
  expect((await restored.check(hash)).outcome.state).toBe("finalized");
  expect(send).toHaveBeenCalledOnce(); await restored.acknowledge(hash); expect(restored.read()).toBeNull();
});
it("imports an exported reference on a fresh origin and checks the real service's chain boundary", async () => {
  const f = fixture(1100); connection.api = f.api;
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v), removeItem: (k: string) => data.delete(k) });
  vi.stubGlobal("navigator", { locks: { request: async (_key: string, _options: unknown, action: (lock: unknown) => unknown) => action({}) } });
  const service = createVenueService({ config: { ...config, gatewayUrl: "https://node.invalid", wsUrl: "wss://node.invalid", rpcUrl: "wss://rpc.invalid",
    nativeAssetId: "native", nativeSymbol: "UNIT", nativeDecimals: 12 } });
  const source = service.depositRecovery(main); const send = vi.fn(async () => ({ state: "unknown" as const, hash }));
  await source.start(async () => ({ ...f.attempt, send }));
  await source.check(hash); const text = source.exportFile(hash);
  data.clear(); f.api.rpc.chain.getBlock.mockClear();
  const target = service.depositRecovery(encodeAddress(decodeAddress(main), 88));
  await target.restore(text);
  expect(target.read()?.outcome.state).toBe("unknown"); expect(target.read()?.history).toBeUndefined();
  expect(f.api.rpc.chain.getBlock).not.toHaveBeenCalled();
  expect((await target.check(hash)).outcome).toEqual({ state: "finalized", hash, blockHash: f.headers.get(1100)!.hash.toHex(), ingressNonce: "41" });
  expect(f.api.rpc.chain.getBlock).toHaveBeenCalledOnce(); expect(send).toHaveBeenCalledOnce();
  expect(target.read()?.imported).toBe(true);
});
it("recovers through a separate archive node when the configured node cannot read history", async () => {
  const configured = fixture(); connection.api = configured.api;
  configured.api.rpc.chain.getBlock.mockRejectedValue(Error("pruned"));
  const archive = fixture(); const disconnect = vi.fn(async () => undefined);
  connection.custom.mockReset().mockReturnValue({ ready: Promise.resolve(archive.api), disconnect });
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v), removeItem: (k: string) => data.delete(k) });
  vi.stubGlobal("navigator", { locks: { request: async (_key: string, _options: unknown, action: (lock: unknown) => unknown) => action({}) } });
  const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
  const service = createVenueService({ config: { ...config, gatewayUrl: "https://node.invalid", wsUrl: "wss://node.invalid", rpcUrl: "wss://rpc.invalid",
    nativeAssetId: "native", nativeSymbol: "UNIT", nativeDecimals: 12 } });
  const recovery = service.depositRecovery(main); const send = vi.fn(async () => ({ state: "unknown" as const, hash }));
  await recovery.start(async () => ({ ...configured.attempt, send }));
  await expect(recovery.check(hash)).rejects.toThrow("pruned");
  const reader = service.depositNode(main, "wss://archive.test/path?key=secret", new AbortController().signal);
  expect(connection.custom).not.toHaveBeenCalled();
  let result = await reader.check(hash);
  for (let page = 0; page < 6 && result.outcome.state === "unknown"; page++) result = await reader.check(hash);
  expect(result.outcome).toEqual({ state: "finalized", hash, blockHash: archive.headers.get(1005)!.hash.toHex(), ingressNonce: "41" });
  await reader.close(); expect(disconnect).toHaveBeenCalledOnce(); expect(connection.custom).toHaveBeenCalledOnce();
  expect(service.connection()).toBe(configured.api); expect(configured.api.rpc.chain.getBlock).toHaveBeenCalledOnce();
  expect(archive.api.rpc.chain.getBlock).toHaveBeenCalledTimes(96); expect(send).toHaveBeenCalledOnce(); expect(fetch).not.toHaveBeenCalled();
  expect(recovery.read()?.outcome.state).toBe("finalized"); expect([...data.values()].join()).not.toContain("secret");
});
it("finds the exact older deposit through bounded pages, with real SCALE field shapes", async () => {
  const f = fixture(); let result = await f.read();
  expect(result.outcome.state).toBe("unknown"); expect(f.api.rpc.chain.getBlock).toHaveBeenCalledTimes(16);
  for (let page = 0; page < 6 && result.outcome.state === "unknown"; page++) result = await f.read(result.history);
  expect(result.outcome).toEqual({ state: "finalized", hash, blockHash: f.headers.get(1005)!.hash.toHex(), ingressNonce: "41" });
  const visited = f.api.rpc.chain.getBlock.mock.calls.map(([id]) => id);
  expect(visited).toHaveLength(96); expect(new Set(visited).size).toBe(96);
});
it("does not clear an absent transaction and checks only new blocks after a complete range", async () => {
  const f = fixture(null); f.setHead(1002); const first = await f.read();
  expect(first.outcome.state).toBe("unknown"); f.api.rpc.chain.getBlock.mockClear();
  await f.read(first.history); expect(f.api.rpc.chain.getBlock).not.toHaveBeenCalled();
  f.setHead(1005); const next = await f.read(first.history);
  expect(next.outcome.state).toBe("unknown"); expect(f.api.rpc.chain.getBlock).toHaveBeenCalledTimes(3);
});
it.each(["wallet", "asset", "amount", "pallet", "call", "unsigned"])("rejects a matching hash with a wrong %s", async part => {
  const f = fixture(1100);
  if (part === "wallet") f.tx.signer = registry.createType("MultiAddress", { Id: config.genesisHash });
  if (part === "asset") f.tx.method.args[0] = registry.createType("DepositAsset", { Local: "8" });
  if (part === "amount") f.tx.method.args[1] = registry.createType("u128", "1");
  if (part === "pallet") f.tx.method.section = "anotherVenue";
  if (part === "call") f.tx.method.method = "claimWithdrawal";
  if (part === "unsigned") f.tx.isSigned = false;
  await expect(f.read()).rejects.toThrow(); expect(f.events).not.toHaveBeenCalled();
});
it("distinguishes finalized failure from missing, wrong-phase or conflicting receipt events", async () => {
  const f = fixture(1100); f.events.mockResolvedValueOnce([f.event("system", "ExtrinsicFailed")]);
  expect((await f.read()).outcome).toEqual({ state: "failed", hash });
  for (const events of [[], [f.event("system", "ExtrinsicSuccess", [], 2)], [f.event("system", "ExtrinsicSuccess"), f.event("system", "ExtrinsicFailed")]]) {
    f.events.mockResolvedValueOnce(events); await expect(f.read()).rejects.toThrow();
  }
});
it("rejects another chain, venue instance, changed anchor and tampered search cursor", async () => {
  const f = fixture(); const first = await f.read();
  await expect(readDepositAnchor(f.api as never, { ...config, genesisHash: hash })).rejects.toThrow();
  await expect(readDepositAnchor(f.api as never, { ...config, venueId: 1 })).rejects.toThrow();
  await expect(readDepositReceipt(f.api as never, config, { ...f.attempt, beforeHash: hash })).rejects.toThrow();
  await expect(f.read({ ...first.history, nextHash: hash })).rejects.toThrow();
});
it("keeps a pruned or stalled read unresolved and stops late RPC work", async () => {
  const f = fixture(); f.api.rpc.chain.getBlock.mockRejectedValueOnce(Error("pruned")); await expect(f.read()).rejects.toThrow();
  vi.useFakeTimers(); let finish!: (value: unknown) => void;
  f.api.rpc.chain.getBlock.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }) as never);
  const pending = f.read(); const checked = expect(pending).rejects.toThrow();
  await vi.advanceTimersByTimeAsync(10_001); await checked;
  finish({ block: { header: f.headers.get(1100)!, extrinsics: [f.tx] } }); await vi.advanceTimersByTimeAsync(1);
  expect(f.events).not.toHaveBeenCalled();
});
it("names the refusal from the block's own event when the reply was lost", async () => {
  const f = fixture(1100); const error = { isModule: true, asModule: {} };
  f.events.mockResolvedValueOnce([f.event("system", "ExtrinsicFailed", [error])]);
  const at = await f.api.at();
  f.api.at.mockResolvedValue({ ...at, registry: { findMetaError: () => ({ section: "venueSettlement", name: "HaltedError" }) } } as never);
  expect((await f.read()).outcome).toEqual({ state: "failed", hash, why: "halted" });
});
