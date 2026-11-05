// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { TypeRegistry } from "@polkadot/types/create";
import { createVenueService } from "./service";
import type { VenueConfig } from "@/venue/config";
import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";
import type { RemovalFeeQuote } from "@/lib/account/removalFee";

const { connection } = vi.hoisted(() => ({ connection: { api: undefined as unknown } }));
vi.mock("./chain", async (actual) => ({ ...(await actual<Record<string, unknown>>()), chainConnection: () => connection.api }));
afterEach(() => vi.unstubAllGlobals());

const fixture = () => {
  const registry = new TypeRegistry();
  registry.register({ RemovalAccount: { proxies: "Vec<AccountId>", registeredAt: "u32" }, RemovalOwner: { main: "AccountId" } });
  const main = `0x${"11".repeat(32)}`, proxy = `0x${"22".repeat(32)}`;
  const genesisHash = `0x${"33".repeat(32)}`, beforeHash = `0x${"44".repeat(32)}`, afterHash = `0x${"55".repeat(32)}`, txHash = `0x${"66".repeat(32)}`;
  let applied = false;
  const records = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => records.get(key) ?? null, setItem: (key: string, value: string) => { records.set(key, value); }, removeItem: (key: string) => { records.delete(key); } });
  vi.stubGlobal("navigator", { locks: { request: async (_key: string, _options: unknown, action: (lock: unknown) => unknown) => action({ name: "removal" }) } });
  const event = { phase: registry.createType("Phase", { ApplyExtrinsic: 0 }), event: { section: "system", method: "ExtrinsicSuccess" } };
  const header = (n: number) => registry.createType("Header", { number: n, parentHash: beforeHash });
  const api = {
    isReady: Promise.resolve(), genesisHash: registry.createType("Hash", genesisHash),
    runtimeVersion: { specVersion: registry.createType("u32", 1), transactionVersion: registry.createType("u32", 1) },
    rpc: { chain: {
      getFinalizedHead: async () => registry.createType("Hash", applied ? afterHash : beforeHash),
      getHeader: async (hash: unknown) => header(String(hash) === afterHash ? 1001 : 1000),
      getBlock: vi.fn(async () => ({ block: { header: header(applied ? 1001 : 1000), extrinsics: applied ? [{ hash: registry.createType("Hash", txHash) }] : [] } })),
    }, system: { properties: async () => registry.createType("ChainProperties", {}) } },
    at: async (hash: unknown) => ({ query: {
      venueSettlement: {
        accounts: async () => registry.createType("Option<RemovalAccount>", { proxies: String(hash) === afterHash ? [] : [proxy], registeredAt: 1 }),
        proxyOwner: async () => registry.createType("Option<RemovalOwner>", String(hash) === afterHash ? null : { main }),
      },
      system: { events: async () => [event] },
    } }),
  };
  connection.api = api;
  const signed = { hash: registry.createType("Hash", txHash), send: vi.fn(async (callback) => {
    expect(JSON.parse([...records.values()][0])).toMatchObject({ hash: txHash, state: "pending" });
    applied = true;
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
  return { service, main, proxy, wallet, start, api, registry, removeProxy, paymentInfo, signAsync, signed, fetch, records };
};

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
