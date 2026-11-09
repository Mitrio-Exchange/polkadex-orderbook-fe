// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { TypeRegistry } from "@polkadot/types/create";
import { readDeviceAccess, readDeviceLink } from "./deviceAccess";

const main = "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY";
const proxy = "5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty";
const config = { genesisHash: `0x${"55".repeat(32)}`, pallet: "VenueSettlement", venueId: 0 };
const registry = new TypeRegistry();
registry.register({
  VenueAsset: { _enum: { Native: "Null", Local: "u128" } },
  DeviceScope: { markets: "Vec<(VenueAsset,VenueAsset)>", maxOrderNotional: "Option<u128>", dailyNotional: "Option<u128>", expiresAt: "Option<u64>" },
  DeviceRecord: { main: "AccountId", scope: "Option<DeviceScope>", deposit: "u128" },
  DeviceAccount: { proxies: "Vec<AccountId>", registeredAt: "u32" },
});
const scope = { markets: [[{ Native: null }, { Local: "7" }]], maxOrderNotional: "340282366920938463463374607431768211455", dailyNotional: "0", expiresAt: "18446744073709551615" };
const record = (value: unknown) => registry.createType("Option<DeviceRecord>", value);
const fixture = () => {
  const pallet = {
    accounts: vi.fn().mockResolvedValue(registry.createType("Option<DeviceAccount>", { proxies: [proxy], registeredAt: 2 })),
    proxyOwner: vi.fn().mockResolvedValue(record({ main, scope, deposit: 5 })),
  };
  const at = { query: { venueSettlement: pallet }, consts: { venueSettlement: { venueId: registry.createType("u32", 0), maxProxies: registry.createType("u32", 7), dailyWindow: registry.createType("u64", 7200) } } };
  const api = {
    isReady: Promise.resolve(), genesisHash: { toHex: () => config.genesisHash },
    rpc: { chain: { getFinalizedHead: vi.fn().mockResolvedValue("0xfinal"), getHeader: vi.fn().mockResolvedValue({ number: registry.createType("u64", 1000) }) } },
    at: vi.fn().mockResolvedValue(at),
    consts: { venueSettlement: { maxProxies: registry.createType("u32", 3) } },
  };
  return { api, at, pallet, read: () => readDeviceAccess(api as never, config, main) };
};

describe("public device access from one finalized chain state", () => {
  it("refuses another venue on the same chain before sending account addresses", async () => {
    const f = fixture(); f.at.consts.venueSettlement.venueId = registry.createType("u32", 1);
    await expect(f.read()).rejects.toThrow();
    expect(f.pallet.accounts).not.toHaveBeenCalled(); expect(f.pallet.proxyOwner).not.toHaveBeenCalled();
  });
  it("stops after a late finalized-head reply without starting more reads", async () => {
    const f = fixture(); const stop = new AbortController();
    let finish!: (head: string) => void;
    f.api.rpc.chain.getFinalizedHead.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const promise = readDeviceLink(f.api as never, config, main, proxy, undefined, stop.signal);
    const rejected = expect(promise).rejects.toThrow();
    await vi.waitFor(() => expect(f.api.rpc.chain.getFinalizedHead).toHaveBeenCalled());
    stop.abort(); await rejected; finish("0xfinal");
    await Promise.resolve(); await Promise.resolve();
    expect(f.api.at).not.toHaveBeenCalled(); expect(f.pallet.accounts).not.toHaveBeenCalled();
  });
  it("reads runtime slots and exact u128/u64 permissions from real SCALE records", async () => {
    const { api, pallet, read } = fixture();
    expect(await read()).toEqual({ main, block: "1000", maxProxies: 7, dailyWindow: "7200", devices: [{ address: proxy, scope: { markets: ["native_local:7"], perOrder: scope.maxOrderNotional, rolling: "0", expiresAt: scope.expiresAt } }] });
    expect(api.at).toHaveBeenCalledWith("0xfinal");
    expect(api.rpc.chain.getHeader).toHaveBeenCalledWith("0xfinal");
    expect(pallet.accounts).toHaveBeenCalledWith(main);
    expect(pallet.proxyOwner).toHaveBeenCalledWith(proxy);
  });
  it("distinguishes unscoped access from a scope with no caps and every pair", async () => {
    const { pallet, read } = fixture();
    pallet.proxyOwner.mockResolvedValueOnce(record({ main, scope: null, deposit: 5 }));
    expect((await read()).devices[0].scope).toBeNull();
    pallet.proxyOwner.mockResolvedValueOnce(record({ main, scope: { markets: [] }, deposit: 5 }));
    expect((await read()).devices[0].scope).toEqual({ markets: [], perOrder: null, rolling: null, expiresAt: null });
  });
  it("returns an empty list only for a successful absent or empty Accounts read", async () => {
    const { pallet, read } = fixture();
    pallet.accounts.mockResolvedValueOnce(registry.createType("Option<DeviceAccount>", null));
    expect((await read()).devices).toEqual([]);
    pallet.accounts.mockResolvedValueOnce(registry.createType("Option<DeviceAccount>", { proxies: [], registeredAt: 2 }));
    expect((await read()).devices).toEqual([]);
    expect(pallet.proxyOwner).not.toHaveBeenCalled();
  });
  it("rejects the wrong chain before querying storage", async () => {
    const { api, read } = fixture();
    api.genesisHash.toHex = () => `0x${"66".repeat(32)}`;
    await expect(read()).rejects.toThrow();
    expect(api.at).not.toHaveBeenCalled();
  });
  it("confirms removal only when both finalized storage entries agree", async () => {
    const { api, pallet } = fixture();
    expect(await readDeviceLink(api as never, config, main, proxy)).toEqual({ linked: true, block: "1000" });
    pallet.accounts.mockResolvedValue(registry.createType("Option<DeviceAccount>", { proxies: [], registeredAt: 2 }));
    await expect(readDeviceLink(api as never, config, main, proxy)).rejects.toThrow();
    pallet.proxyOwner.mockResolvedValue(record(null));
    expect(await readDeviceLink(api as never, config, main, proxy)).toEqual({ linked: false, block: "1000" });
    pallet.accounts.mockResolvedValue(registry.createType("Option<DeviceAccount>", { proxies: [proxy], registeredAt: 2 }));
    await expect(readDeviceLink(api as never, config, main, proxy)).rejects.toThrow();
  });
  it.each([null, { main: proxy, scope, deposit: 5 }])("rejects missing or mismatched ownership: %j", async (value) => {
    const { pallet, read } = fixture();
    pallet.proxyOwner.mockResolvedValueOnce(record(value));
    await expect(read()).rejects.toThrow();
  });
  it("keeps failed reads and missing runtime limits distinct from empty access", async () => {
    const { at, pallet, read } = fixture();
    pallet.accounts.mockRejectedValueOnce(new Error("offline"));
    await expect(read()).rejects.toThrow("offline");
    delete (at.consts.venueSettlement as Partial<typeof at.consts.venueSettlement>).maxProxies;
    await expect(read()).rejects.toThrow();
  });
  it.each([{}, { isSome: false, unwrap: undefined }, { isSome: true, unwrap: () => ({}) }])("refuses malformed storage: %j", async (value) => {
    const { pallet, read } = fixture();
    pallet.accounts.mockResolvedValueOnce(value as never);
    await expect(read()).rejects.toThrow();
  });
  it.each([undefined, { isSome: true, unwrap: () => "-1" }, { isSome: true, unwrap: () => (2n ** 128n).toString() }])("does not turn a malformed cap into unlimited access: %j", async (cap) => {
    const { pallet, read } = fixture();
    const empty = registry.createType("Option<u128>", null);
    pallet.proxyOwner.mockResolvedValueOnce({ isSome: true, unwrap: () => ({ main,
      scope: { isSome: true, unwrap: () => ({ markets: [], maxOrderNotional: cap, dailyNotional: empty, expiresAt: empty }) },
    }) } as never);
    await expect(read()).rejects.toThrow();
  });
  it("times out when the node never becomes ready", async () => {
    vi.useFakeTimers();
    try {
      const { api, read } = fixture();
      api.isReady = new Promise(() => {});
      const result = expect(read()).rejects.toMatchObject({ kind: "network" });
      await vi.advanceTimersByTimeAsync(15000);
      await result;
    } finally { vi.useRealTimers(); }
  });
});
