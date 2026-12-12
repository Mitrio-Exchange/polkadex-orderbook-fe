// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { encodeRegistration, type ScopeInput } from "@/venue/codec";
import { u8aToHex, hexToU8a } from "@polkadot/util";
import { TypeRegistry } from "@polkadot/types/create";
import { confirmDevice, createDeviceRegistration, scopeArgument, readDeviceRegistration, readDeviceSetup, type DeviceRequest } from "./deviceRegistration";
import { createVenueRest } from "@/venue/rest";
import { VenueError } from "@/venue/errors";

const main = "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY";
const proxy = "5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty";
const scope: ScopeInput = {
  markets: ["native_local:7"], max_order_notional: "1000000000",
  daily_notional: "5000000000", expires_at: 9000,
};
const request: DeviceRequest = { main, proxy, scope };
const scopeHex = u8aToHex(encodeRegistration({ ...request, expires_at: 0 }).slice(32, -8));

describe("confirmation of this device's approved permissions", () => {
  it("does not treat the sponsor's transaction-pool response as installation", async () => {
    const read = vi.fn().mockResolvedValueOnce(null).mockResolvedValue({ main, scopeHex });
    const wait = vi.fn().mockResolvedValue(undefined);
    await expect(confirmDevice(request, { read, wait, attempts: 2 })).resolves.toBeUndefined();
    expect(read).toHaveBeenCalledTimes(2);
    expect(wait).toHaveBeenCalledTimes(1);
  });

  it("leaves a missing key pending after bounded reads, without any resubmission", async () => {
    const read = vi.fn().mockResolvedValue(null);
    await expect(confirmDevice(request, { read, wait: async () => undefined, attempts: 2 }))
      .rejects.toMatchObject({ kind: "network", reason: "setup_pending" });
    expect(read).toHaveBeenCalledTimes(2);
  });

  it.each([
    { main: proxy, scopeHex },
    { main, scopeHex: "0x00" },
    { main, scopeHex: `${scopeHex}00` },
  ])("refuses the wrong owner or different installed scope: %j", async (record) => {
    await expect(confirmDevice(request, { read: async () => record }))
      .rejects.toMatchObject({ kind: "forbidden", reason: "setup_mismatch" });
  });

  it("keeps a failed chain read distinct from an absent registration", async () => {
    await expect(confirmDevice(request, { read: async () => { throw new Error("offline"); } }))
      .rejects.toThrow("offline");
  });

  it("passes identical market and amount limits to direct on-chain setup", () => {
    expect(scopeArgument(scope)).toEqual({
      markets: [[{ Native: null }, { Local: "7" }]],
      maxOrderNotional: "1000000000", dailyNotional: "5000000000", expiresAt: 9000,
    });
    expect(() => scopeArgument({ ...scope, markets: ["not-a-market"] })).toThrow();
  });
});

describe("setup reads", () => {
  const genesisHash = `0x${"55".repeat(32)}`;
  const number = (n: number) => ({ toString: () => String(n), toNumber: () => n });
  const fixture = () => {
    const finalized = {
      query: {
        venueSettlement: {
          accounts: vi.fn().mockResolvedValue({ isSome: false }),
          sponsorMinimum: vi.fn().mockResolvedValue([
            [{ type: "Native" }, number(100)],
            [{ type: "Local", value: number(7) }, number(200)],
          ]),
          proxyOwner: vi.fn().mockResolvedValue({ isSome: true, unwrap: () => ({ main: { toString: () => main }, scope: { toU8a: () => hexToU8a(scopeHex) } }) }),
        },
        system: { account: vi.fn().mockResolvedValue({ data: { free: number(50) } }) },
        assets: { account: vi.fn().mockResolvedValue({ isSome: true, unwrap: () => ({ balance: number(300) }) }) },
      },
    };
    // The chain's clock, at the finalized head and at the block the measurement starts from.
    const clock = { now: vi.fn().mockResolvedValue(number(1_700_000_600_000)) };
    const earlier = { query: { timestamp: { now: vi.fn().mockResolvedValue(number(1_700_000_000_000)) } } };
    Object.assign(finalized.query, { timestamp: clock });
    const api = {
      isReady: Promise.resolve(), genesisHash: { toHex: () => genesisHash },
      rpc: { chain: {
        getFinalizedHead: vi.fn().mockResolvedValue("0xfinal"), getHeader: vi.fn().mockResolvedValue({ number: number(1000) }),
        getBlockHash: vi.fn().mockResolvedValue("0xearlier"),
      } },
      at: vi.fn(async (hash: string) => (hash === "0xearlier" ? earlier : finalized)),
      consts: {
        venueSettlement: { venueId: number(0), registrationDeposit: number(10), proxyDeposit: number(5), dailyWindow: number(7200) },
        babe: { expectedBlockTime: number(12000) } as { expectedBlockTime: ReturnType<typeof number> } | undefined,
        timestamp: { minimumPeriod: number(0) },
      },
    };
    return { api, finalized, earlier, clock };
  };

  it("reads finalized storage and qualifies when ANY sponsor minimum is met", async () => {
    const { api } = fixture();
    const result = await readDeviceSetup(api as never, { genesisHash, pallet: "VenueSettlement" }, main);
    expect(api.at).toHaveBeenCalledWith("0xfinal");
    expect(api.rpc.chain.getHeader).toHaveBeenCalledWith("0xfinal");
    expect(result).toMatchObject({ block: 1000, dailyWindow: 7200, blockTimeMs: 12000, registered: false, sponsorEligible: true, deposit: "15" });
  });

  it("uses the published block time and does not measure it", async () => {
    const { api } = fixture();
    expect((await readDeviceSetup(api as never, { genesisHash, pallet: "VenueSettlement" }, main)).blockTimeMs).toBe(12000);
    expect(api.rpc.chain.getBlockHash).not.toHaveBeenCalled();
  });

  // A development chain can publish no block time: no BABE, and a timestamp minimum period of 0.
  // The chain's own clock still says how long its blocks take.
  it("measures the block time from finalized timestamps when the chain publishes none", async () => {
    const { api } = fixture();
    api.consts.babe = undefined;
    const result = await readDeviceSetup(api as never, { genesisHash, pallet: "VenueSettlement" }, main);
    expect(api.rpc.chain.getBlockHash).toHaveBeenCalledWith(900);
    expect(result.blockTimeMs).toBe(6000);
  });

  it("rounds a measured block time to whole milliseconds", async () => {
    const { api, earlier } = fixture();
    api.consts.babe = undefined;
    earlier.query.timestamp.now.mockResolvedValue(number(1_700_000_000_001));
    expect((await readDeviceSetup(api as never, { genesisHash, pallet: "VenueSettlement" }, main)).blockTimeMs).toBe(6000);
  });

  it.each([
    ["the chain is shorter than the measurement", (f: ReturnType<typeof fixture>) => f.api.rpc.chain.getHeader.mockResolvedValue({ number: number(99) })],
    ["the clock did not move", (f: ReturnType<typeof fixture>) => f.earlier.query.timestamp.now.mockResolvedValue(number(1_700_000_600_000))],
    ["the clock went backwards", (f: ReturnType<typeof fixture>) => f.earlier.query.timestamp.now.mockResolvedValue(number(1_700_000_700_000))],
    ["the earlier block cannot be read", (f: ReturnType<typeof fixture>) => f.api.rpc.chain.getBlockHash.mockRejectedValue(new Error("pruned"))],
    ["the chain has no clock", (f: ReturnType<typeof fixture>) => { delete (f.finalized.query as { timestamp?: unknown }).timestamp; }],
  ])("keeps the block time unknown when %s", async (_, change) => {
    const f = fixture();
    f.api.consts.babe = undefined;
    change(f);
    const result = await readDeviceSetup(f.api as never, { genesisHash, pallet: "VenueSettlement" }, main);
    expect(result.blockTimeMs).toBeNull();
    expect(result.dailyWindow).toBe(7200);
  });

  it("rejects a different chain before reading private account state", async () => {
    const { api } = fixture();
    await expect(readDeviceSetup(api as never, { genesisHash: `0x${"66".repeat(32)}`, pallet: "VenueSettlement" }, main))
      .rejects.toMatchObject({ kind: "config" });
    expect(api.at).not.toHaveBeenCalled();
  });

  it("does not offer sponsorship when no minimum is configured", async () => {
    const { api, finalized } = fixture();
    finalized.query.venueSettlement.sponsorMinimum.mockResolvedValue([]);
    expect((await readDeviceSetup(api as never, { genesisHash, pallet: "VenueSettlement" }, main)).sponsorEligible).toBe(false);
  });

  it("compares the real SCALE Option from pallet ProxyRecord, including its Some byte", async () => {
    const registry = new TypeRegistry();
    // pallets/venue-settlement/src/types.rs: AssetId, ProxyScope and ProxyRecord.
    registry.register({ VenueAsset: { _enum: { Native: "Null", Local: "u128" } },
      DeviceScope: { markets: "Vec<(VenueAsset,VenueAsset)>", maxOrderNotional: "Option<u128>", dailyNotional: "Option<u128>", expiresAt: "Option<u64>" },
      DeviceRecord: { main: "AccountId", scope: "Option<DeviceScope>", deposit: "u128" } });
    const { api, finalized } = fixture();
    const installed = registry.createType("Option<DeviceRecord>", { main, scope: scopeArgument(scope), deposit: "5" });
    finalized.query.venueSettlement.proxyOwner.mockResolvedValue(installed as never);
    expect(await readDeviceRegistration(api as never, { genesisHash, pallet: "VenueSettlement" }, proxy)).toEqual({ main, scopeHex });
  });

  const flow = () => {
    const { api, finalized } = fixture();
    const proxyOwner = finalized.query.venueSettlement.proxyOwner;
    const config = { genesisHash, venueId: 0, pallet: "VenueSettlement", sponsoredRegistration: true };
    const fetch = vi.fn<typeof globalThis.fetch>(async url => String(url).endsWith("/auth/challenge")
      ? new Response(JSON.stringify({challenge: "0x" + "12".repeat(32), expires_at_ms: 9e12, chain_genesis_hash: genesisHash, venue_id: 0}))
      : new Response(JSON.stringify({ submitted: true, extrinsic_hash: `0x${"ab".repeat(32)}` }), {status: 202}));
    const calls = { addProxy: vi.fn(async () => ({ name: "add" })), register: vi.fn(async () => ({ name: "register" })), batch: vi.fn(async () => null) };
    const setup = createDeviceRegistration({ config: config as never, api: () => api as never,
      rest: createVenueRest({ baseUrl: "http://localhost:8081", fetch }), calls: calls as never });
    const mainKey = { address: main, sign: vi.fn(async () => new Uint8Array(64)) };
    return { setup, calls, fetch, mainKey, proxyOwner };
  };

  it("sends the approved scope to the sponsor and waits for chain confirmation after 202", async () => {
    const { setup, fetch, mainKey, proxyOwner } = flow();
    proxyOwner.mockResolvedValueOnce({ isSome: false } as never);
    await setup.register(request, { main: mainKey, mode: "sponsored", send: vi.fn() });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(fetch.mock.calls[1][1]?.body))).toMatchObject({ main, proxy, scope, expires_at: 1010 });
    expect(proxyOwner).toHaveBeenCalledTimes(2);
  });

  it("passes the exact same limits through direct setup without using a sponsor", async () => {
    const { setup, calls, fetch, mainKey, proxyOwner } = flow();
    proxyOwner.mockResolvedValueOnce({ isSome: false } as never);
    const send = vi.fn();
    await setup.register(request, { main: mainKey, mode: "direct", send });
    expect(calls.addProxy).toHaveBeenCalledWith(proxy, scope);
    expect(send.mock.calls.map(([call]) => call.name)).toEqual(["register", "add"]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends register and add as one batch where the runtime has batchAll, so the wallet asks once", async () => {
    // Took over from the unscoped hook tests deleted in the review of sprint 4.
    const { setup, calls, mainKey, proxyOwner } = flow();
    calls.batch.mockImplementationOnce(async () => ({ name: "batch" }) as never);
    proxyOwner.mockResolvedValueOnce({ isSome: false } as never);
    const send = vi.fn();
    await setup.register(request, { main: mainKey, mode: "direct", send });
    expect(calls.addProxy).toHaveBeenCalledWith(proxy, scope);
    expect(send.mock.calls.map(([call]) => call.name)).toEqual(["batch"]);
  });

  it("does not classify a failed read after sponsor acceptance as a fresh refusal", async () => {
    const { setup, fetch, mainKey, proxyOwner } = flow();
    proxyOwner.mockResolvedValueOnce({ isSome: false } as never)
      .mockRejectedValueOnce(new VenueError({ kind: "config", message: "node settings changed" }));
    await expect(setup.register(request, { main: mainKey, mode: "sponsored", send: vi.fn() }))
      .rejects.toMatchObject({ kind: "network", reason: "setup_pending" });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("refuses the wrong venue before setup reads can claim success", async () => {
    const { api } = fixture();
    await expect(readDeviceRegistration(api as never, { genesisHash, pallet: "VenueSettlement", venueId: 9 }, proxy))
      .rejects.toMatchObject({ kind: "config" });
  });

  it("only reads when resuming and never signs or posts again", async () => {
    const { setup, calls, fetch, mainKey } = flow();
    const send = vi.fn();
    await setup.register(request, { main: mainKey, mode: "sponsored", send, checkOnly: true });
    expect(mainKey.sign).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
    expect(calls.addProxy).not.toHaveBeenCalled();
  });

  it("does not send direct calls after a named sponsor refusal", async () => {
    const { setup, calls, fetch, mainKey, proxyOwner } = flow();
    proxyOwner.mockResolvedValueOnce({ isSome: false } as never);
    fetch.mockResolvedValueOnce(new Response(JSON.stringify({ error: "busy", reason: "rate_limited" }), { status: 429 }));
    const send = vi.fn();
    await expect(setup.register(request, { main: mainKey, mode: "sponsored", send })).rejects.toMatchObject({ reason: "rate_limited" });
    expect(send).not.toHaveBeenCalled();
    expect(calls.addProxy).not.toHaveBeenCalled();
  });
});
