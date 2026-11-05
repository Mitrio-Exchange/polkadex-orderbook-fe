// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { TypeRegistry } from "@polkadot/types/create";
import { createVenueService } from "./service";
import type { VenueConfig } from "@/venue/config";
import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";
import type { RemovalFeeQuote } from "@/lib/account/removalFee";

const { connection } = vi.hoisted(() => ({ connection: { api: undefined as unknown, alternative: undefined as unknown,
  nodeOpen: vi.fn(), nodeDisconnect: vi.fn() } }));
vi.mock("./chain", async (actual) => ({ ...(await actual<Record<string, unknown>>()), chainConnection: () => connection.api }));
vi.mock("./removalNodeConnection", async (actual) => ({ ...(await actual<Record<string, unknown>>()), connectRemovalNode: (url: string) => {
  connection.nodeOpen(url); return { ready: Promise.resolve(connection.alternative), disconnect: connection.nodeDisconnect };
} }));
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

const fixture = () => {
  const registry = new TypeRegistry();
  registry.register({ RemovalAccount: { proxies: "Vec<AccountId>", registeredAt: "u32" }, RemovalOwner: { main: "AccountId" } });
  const main = `0x${"11".repeat(32)}`, proxy = `0x${"22".repeat(32)}`;
  const genesisHash = `0x${"33".repeat(32)}`, txHash = `0x${"66".repeat(32)}`;
  const headers = new Map<number, ReturnType<typeof registry.createType<"Header">>>();
  for (let n = 1000; n <= 1100; n++) headers.set(n, registry.createType("Header", {
    number: n, parentHash: headers.get(n - 1)?.hash.toHex() ?? `0x${"00".repeat(32)}`,
  }));
  const header = (n: number) => headers.get(n)!;
  const headerFor = (hash: unknown) => [...headers.values()].find((h) => h.hash.toHex() === String(hash))!;
  let finalizedHeight = 1000;
  const records = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => records.get(key) ?? null, setItem: (key: string, value: string) => { records.set(key, value); }, removeItem: (key: string) => { records.delete(key); } });
  vi.stubGlobal("navigator", { locks: { request: async (_key: string, _options: unknown, action: (lock: unknown) => unknown) => action({ name: "removal" }) } });
  const event = { phase: registry.createType("Phase", { ApplyExtrinsic: 0 }), event: { section: "system", method: "ExtrinsicSuccess" } };
  const transaction = { hash: registry.createType("Hash", txHash), isSigned: true,
    signer: registry.createType("MultiAddress", { Id: main }),
    method: { section: "venueSettlement", method: "removeProxy", args: [registry.createType("AccountId", proxy)] } };
  const api = {
    isReady: Promise.resolve(), genesisHash: registry.createType("Hash", genesisHash),
    runtimeVersion: { specVersion: registry.createType("u32", 1), transactionVersion: registry.createType("u32", 1) },
    rpc: { chain: {
      getFinalizedHead: async () => header(finalizedHeight).hash,
      getHeader: async (hash: unknown) => headerFor(hash),
      getBlockHash: async (height: unknown) => header(Number(String(height))).hash,
      getBlock: vi.fn(async (hash: unknown) => ({ block: { header: headerFor(hash),
        extrinsics: headerFor(hash).number.toString() === "1001" ? [transaction] : [] } })),
    }, system: { properties: async () => registry.createType("ChainProperties", {}) } },
    at: async (hash: unknown) => ({ consts: { venueSettlement: { venueId: registry.createType("u32", 0) } }, query: {
      venueSettlement: {
        accounts: async () => registry.createType("Option<RemovalAccount>", { proxies: headerFor(hash).number.toNumber() > 1000 ? [] : [proxy], registeredAt: 1 }),
        proxyOwner: async () => registry.createType("Option<RemovalOwner>", headerFor(hash).number.toNumber() > 1000 ? null : { main }),
      },
      system: { events: async () => [event] },
    } }),
  };
  connection.api = api;
  connection.alternative = api; connection.nodeOpen.mockClear(); connection.nodeDisconnect.mockReset().mockResolvedValue(undefined);
  const signed = { hash: registry.createType("Hash", txHash), send: vi.fn(async (callback) => {
    expect(JSON.parse([...records.values()][0])).toMatchObject({ hash: txHash, state: "pending" });
    finalizedHeight = 1001;
    callback({ status: { isFinalized: true }, events: [event] });
    return vi.fn();
  }) };
  const signAsync = vi.fn(async () => signed);
  const paymentInfo = vi.fn(async () => registry.createType("RuntimeDispatchInfo", { partialFee: "2000", weight: { refTime: 1, proofSize: 0 }, class: "Normal" }));
  const removeProxy = vi.fn(async () => ({ signAsync, paymentInfo, method: { toHex: () => "0x0102" } }));
  const fetch = vi.fn();
  const config: VenueConfig = { gatewayUrl: "https://gateway.test", wsUrl: "wss://gateway.test", rpcUrl: "wss://rpc.test", genesisHash, venueId: 0,
    pallet: "VenueSettlement", nativeAssetId: "native", nativeSymbol: "UNIT", nativeDecimals: 12 };
  const service = createVenueService({ config, calls: { removeProxy } as never, fetch });
  const wallet = { address: main, signer: { signPayload: vi.fn() } };
  const start = (review: RemovalFeeQuote) => service.deviceRemoval(main).start(proxy, wallet as never, review);
  return { service, main, proxy, wallet, start, api, registry, removeProxy, paymentInfo, signAsync, signed, fetch, records,
    header, headerFor, transaction, advance: (height: number) => { finalizedHeight = height; } };
};

it("finds an old receipt with an independent node while leaving the app's failed signing connection unchanged", async () => {
  const f = fixture(); const review = await f.service.removalFee(f.main, f.proxy);
  f.signed.send.mockRejectedValue(new Error("lost reply"));
  const sent = await f.start(review); f.advance(1100);
  const failedHead = vi.fn(async () => { throw new Error("default node offline"); });
  const defaultApi = { ...f.api, rpc: { ...f.api.rpc, chain: { ...f.api.rpc.chain, getFinalizedHead: failedHead } } };
  connection.api = defaultApi;
  const node = f.service.removalNode(f.main, "wss://independent.test", new AbortController().signal);
  let result = sent;
  try {
    for (let i = 0; i < 7 && result.state === "pending"; i++) result = await node.check(sent.hash);
  } finally { await node.close(); }
  expect(result).toMatchObject({ state: "confirmed", observedBlock: "1100" });
  expect(connection.nodeOpen).toHaveBeenCalledTimes(1); expect(connection.nodeOpen).toHaveBeenCalledWith("wss://independent.test/");
  expect(connection.nodeDisconnect).toHaveBeenCalledTimes(1); expect(failedHead).not.toHaveBeenCalled();
  expect(f.service.connection()).toBe(defaultApi);
  expect(f.signAsync).toHaveBeenCalledTimes(1); expect(f.signed.send).toHaveBeenCalledTimes(1);
  expect(f.paymentInfo).toHaveBeenCalledTimes(2); expect(f.fetch).not.toHaveBeenCalled();
});

it("carries only a public request to a fresh origin and rechecks its result without another send", async () => {
  const f = fixture(); const review = await f.service.removalFee(f.main, f.proxy);
  const sent = await f.start(review); expect(sent.state).toBe("confirmed");
  const text = f.service.deviceRemoval(f.main).exportFile(sent.hash);
  f.records.clear(); f.api.rpc.chain.getBlock.mockClear();
  expect(f.service.deviceRemoval(f.main).read()).toBeNull();
  const restored = await f.service.deviceRemoval(f.main).restore(text);
  expect(restored).toMatchObject({ state: "pending", observedBlock: null });
  expect(restored.history).toBeUndefined(); expect(f.api.rpc.chain.getBlock).not.toHaveBeenCalled();
  expect(await f.service.deviceRemoval(f.main).check(sent.hash)).toMatchObject({ state: "confirmed", observedBlock: "1001" });
  expect(f.signAsync).toHaveBeenCalledTimes(1); expect(f.signed.send).toHaveBeenCalledTimes(1);
  expect(f.paymentInfo).toHaveBeenCalledTimes(2); expect(f.fetch).not.toHaveBeenCalled();
});

it("does not trust a file's key when its matching transaction removes a different key", async () => {
  const f = fixture(); const review = await f.service.removalFee(f.main, f.proxy);
  const sent = await f.start(review); const text = f.service.deviceRemoval(f.main).exportFile(sent.hash);
  f.records.clear();
  await f.service.deviceRemoval(f.main).restore(JSON.stringify({ ...JSON.parse(text), proxy: `0x${"77".repeat(32)}` }));
  await expect(f.service.deviceRemoval(f.main).check(sent.hash)).rejects.toThrow(T.receiptMismatch);
  expect(f.service.deviceRemoval(f.main).read()).toMatchObject({ state: "pending", observedBlock: null });
  expect(f.signed.send).toHaveBeenCalledTimes(1); expect(f.fetch).not.toHaveBeenCalled();
});

it("wires fee review, wallet signing, durable storage and finalized checks without the gateway", async () => {
  const { service, main, proxy, wallet, start, removeProxy, paymentInfo, signAsync, signed, fetch, records } = fixture();
  const review = await service.removalFee(main, proxy);
  expect(signAsync).not.toHaveBeenCalled(); expect(signed.send).not.toHaveBeenCalled(); expect(records.size).toBe(0);
  expect(await start(review)).toMatchObject({ state: "confirmed", observedBlock: "1001" });
  expect(removeProxy).toHaveBeenCalledWith(proxy);
  expect(paymentInfo).toHaveBeenCalledTimes(2);
  expect(paymentInfo).toHaveBeenCalledWith(main, { tip: 0 });
  expect(signAsync).toHaveBeenCalledWith(main, { signer: wallet.signer, tip: 0 });
  expect(signed.send).toHaveBeenCalledTimes(1);
  expect(fetch).not.toHaveBeenCalled();
  expect(service.deviceRemoval(main).read()?.state).toBe("confirmed");
});

it.each(["increased fee", "expired", "wrong wallet", "wrong key", "runtime upgrade", "missing", "offline"])("stops %s before any wallet request or broadcast", async (scenario) => {
  const f = fixture(); let review = await f.service.removalFee(f.main, f.proxy);
  if (scenario === "increased fee") f.paymentInfo.mockResolvedValue(f.registry.createType("RuntimeDispatchInfo", { partialFee: "2001", weight: { refTime: 1, proofSize: 0 }, class: "Normal" }));
  if (scenario === "expired") review = { ...review, quotedAt: Date.now() - 60_000 };
  if (scenario === "wrong wallet") review = { ...review, main: f.proxy };
  if (scenario === "wrong key") review = { ...review, proxy: f.main };
  if (scenario === "runtime upgrade") f.api.runtimeVersion.specVersion = f.registry.createType("u32", 2);
  if (scenario === "missing") review = undefined as never;
  if (scenario === "offline") f.paymentInfo.mockRejectedValue(new Error("offline"));
  await expect(f.start(review)).rejects.toThrow(scenario === "expired" || scenario === "missing" ? T.feeExpired : scenario === "offline" ? T.feeFailed : T.feeChanged);
  expect(f.signAsync).not.toHaveBeenCalled(); expect(f.signed.send).not.toHaveBeenCalled(); expect(f.records.size).toBe(0);
});

it("copies the reviewed fee before an async preflight can change its object", async () => {
  const f = fixture(); const review = await f.service.removalFee(f.main, f.proxy);
  f.paymentInfo.mockResolvedValue(f.registry.createType("RuntimeDispatchInfo", { partialFee: "2001", weight: { refTime: 1, proofSize: 0 }, class: "Normal" }));
  const request = f.start(review); review.fee = "2001";
  await expect(request).rejects.toThrow(T.feeChanged);
  expect(f.signAsync).not.toHaveBeenCalled();
});

it("does not require another fee estimate to recover an already sent request", async () => {
  const f = fixture(); const review = await f.service.removalFee(f.main, f.proxy);
  f.signed.send.mockRejectedValue(new Error("disconnected"));
  expect(await f.start(review)).toMatchObject({ state: "pending" });
  const hash = f.service.deviceRemoval(f.main).read()!.hash;
  f.paymentInfo.mockRejectedValue(new Error("fee service offline"));
  expect(await f.service.deviceRemoval(f.main).check(hash)).toMatchObject({ state: "pending" });
  expect(f.paymentInfo).toHaveBeenCalledTimes(2);
  expect(f.signed.send).toHaveBeenCalledTimes(1);
});

it("recovers an old receipt from a legacy record across reloads without sending again", async () => {
  const f = fixture(); const review = await f.service.removalFee(f.main, f.proxy);
  f.signed.send.mockRejectedValue(new Error("lost reply"));
  const sent = await f.start(review);
  const { history: _history, ...legacy } = sent;
  f.records.set([...f.records.keys()][0], JSON.stringify(legacy));
  f.advance(1100);
  let result = await f.service.deviceRemoval(f.main).check(sent.hash);
  expect(result).toMatchObject({ state: "pending", history: { nextBlock: "1084" } });
  expect(f.service.deviceRemoval(f.main).read()?.history?.nextBlock).toBe("1084");
  for (let page = 0; page < 6 && result.state === "pending"; page++) {
    result = await f.service.deviceRemoval(f.main).check(sent.hash);
  }
  expect(result).toMatchObject({ state: "confirmed", observedBlock: "1100" });
  const visited = f.api.rpc.chain.getBlock.mock.calls.map(([hash]) => f.headerFor(hash).number.toString());
  expect(visited).toHaveLength(100); expect(new Set(visited).size).toBe(100);
  expect(f.signAsync).toHaveBeenCalledTimes(1); expect(f.signed.send).toHaveBeenCalledTimes(1);
  expect(f.fetch).not.toHaveBeenCalled(); expect(f.paymentInfo).toHaveBeenCalledTimes(2);
});

it.each(["stop", "timeout"])("preserves recovery on %s and ignores a late node response", async (reason) => {
  const f = fixture(); const review = await f.service.removalFee(f.main, f.proxy);
  f.signed.send.mockRejectedValue(new Error("lost reply"));
  const sent = await f.start(review); f.advance(1100);
  let finish!: (value: unknown) => void;
  f.api.rpc.chain.getBlock.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  const stop = new AbortController();
  if (reason === "timeout") vi.useFakeTimers();
  const request = f.service.deviceRemoval(f.main).check(sent.hash, stop.signal);
  const rejected = expect(request).rejects.toThrow();
  if (reason === "timeout") await vi.advanceTimersByTimeAsync(15_000);
  else { await vi.waitFor(() => expect(f.api.rpc.chain.getBlock).toHaveBeenCalledTimes(1)); stop.abort(); }
  await rejected;
  finish({ block: { header: f.header(1100), extrinsics: [] } });
  await Promise.resolve(); await Promise.resolve();
  expect(f.service.deviceRemoval(f.main).read()).toEqual(sent);
  expect(f.api.rpc.chain.getBlock).toHaveBeenCalledTimes(1);
  expect(f.signed.send).toHaveBeenCalledTimes(1);
});
