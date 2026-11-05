// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { TypeRegistry } from "@polkadot/types/create";
import { createVenueService } from "./service";
import type { VenueConfig } from "@/venue/config";

const { connection } = vi.hoisted(() => ({ connection: { api: undefined as unknown } }));
vi.mock("./chain", async (actual) => ({ ...(await actual<Record<string, unknown>>()), chainConnection: () => connection.api }));
afterEach(() => vi.unstubAllGlobals());

it("wires wallet signing, durable storage, finalized receipt and access checks without the gateway", async () => {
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
  connection.api = {
    isReady: Promise.resolve(), genesisHash: registry.createType("Hash", genesisHash),
    rpc: { chain: {
      getFinalizedHead: async () => registry.createType("Hash", applied ? afterHash : beforeHash),
      getHeader: async (hash: unknown) => header(String(hash) === afterHash ? 1001 : 1000),
      getBlock: vi.fn(async () => ({ block: { header: header(1001), extrinsics: [{ hash: registry.createType("Hash", txHash) }] } })),
    } },
    at: async (hash: unknown) => ({ query: {
      venueSettlement: {
        accounts: async () => registry.createType("Option<RemovalAccount>", { proxies: String(hash) === afterHash ? [] : [proxy], registeredAt: 1 }),
        proxyOwner: async () => registry.createType("Option<RemovalOwner>", String(hash) === afterHash ? null : { main }),
      },
      system: { events: async () => [event] },
    } }),
  };
  const signed = { hash: registry.createType("Hash", txHash), send: vi.fn(async (callback) => {
    expect(JSON.parse([...records.values()][0])).toMatchObject({ hash: txHash, state: "pending" });
    applied = true;
    callback({ status: { isFinalized: true }, events: [event] });
    return vi.fn();
  }) };
  const signAsync = vi.fn(async () => signed);
  const removeProxy = vi.fn(async () => ({ signAsync }));
  const fetch = vi.fn();
  const config: VenueConfig = { gatewayUrl: "https://gateway.test", wsUrl: "wss://gateway.test", rpcUrl: "wss://rpc.test", genesisHash, venueId: 0,
    pallet: "VenueSettlement", nativeAssetId: "native", nativeSymbol: "UNIT", nativeDecimals: 12 };
  const service = createVenueService({ config, calls: { removeProxy } as never, fetch });
  const wallet = { address: main, signer: { signPayload: vi.fn() } };
  expect(await service.deviceRemoval(main).start(proxy, wallet as never)).toMatchObject({ state: "confirmed", observedBlock: "1001" });
  expect(removeProxy).toHaveBeenCalledWith(proxy);
  expect(signAsync).toHaveBeenCalledWith(main, { signer: wallet.signer });
  expect(signed.send).toHaveBeenCalledTimes(1);
  expect(fetch).not.toHaveBeenCalled();
  expect(service.deviceRemoval(main).read()?.state).toBe("confirmed");
});
