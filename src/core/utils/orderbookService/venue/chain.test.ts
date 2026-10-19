// @vitest-environment node
// Node, not jsdom: under jsdom util-crypto computes SS58 checksums wrongly (two Uint8Array realms).
import { decodeAddress, encodeAddress } from "@polkadot/util-crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Asset } from "../types";

// The node, as far as these reads see it; each test sets what the chain holds.
const chain = {
  meta: { symbol: "VQ", name: "Venue Quote", decimals: 6 },
  owner: null as Record<string, unknown> | null,
  record: null as Record<string, unknown> | null,
  native: { free: 3_000_000_000_000n, frozen: 1_000_000_000_000n },
  held: new Map<string, bigint>(),
  hang: false,
};
const answer = <T>(value: T): Promise<T> => (chain.hang ? new Promise<T>(() => undefined) : Promise.resolve(value));
const json = (value: unknown) => answer({ toJSON: () => value });
const api = {
  query: {
    assets: {
      metadata: vi.fn((_id: bigint) =>
        answer({
          symbol: { toUtf8: () => chain.meta.symbol },
          name: { toUtf8: () => chain.meta.name },
          decimals: { toNumber: () => chain.meta.decimals },
        })
      ),
      account: vi.fn((id: bigint, _who: string) => {
        const balance = chain.held.get(String(id));
        return answer({ isSome: balance !== undefined, unwrap: () => ({ balance: { toBigInt: () => balance } }) });
      }),
    },
    system: {
      account: vi.fn((_who: string) =>
        answer({ data: { free: { toBigInt: () => chain.native.free }, frozen: { toBigInt: () => chain.native.frozen } } })
      ),
    },
    venueSettlement: {
      proxyOwner: vi.fn((_proxy: string) => json(chain.owner)),
      accounts: vi.fn((_main: string) => json(chain.record)),
    },
  },
};
const create = vi.fn(async () => api);
vi.mock("@polkadot/api", () => ({ ApiPromise: { create: () => create() }, WsProvider: vi.fn() }));

const { chainReader, inFormatOf, palletKey } = await import("./chain");

const ALICE = "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY";
const BOB = "5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty";
const in88 = (address: string) => encodeAddress(decodeAddress(address), 88);
const UNIT: Asset = { id: "native", ticker: "Unit", name: "Unit", decimal: 12 };
const VQ: Asset = { id: "local:7", ticker: "VQ", name: "Venue Quote", decimal: 6 };

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(chain, {
    meta: { symbol: "VQ", name: "Venue Quote", decimals: 6 },
    owner: null,
    record: null,
    native: { free: 3_000_000_000_000n, frozen: 1_000_000_000_000n },
    held: new Map(),
    hang: false,
  });
});
afterEach(() => vi.useRealTimers());

describe("names and formats", () => {
  it("finds a pallet's storage under polkadot.js's lower camel name", () => {
    expect(palletKey("VenueSettlement")).toBe("venueSettlement");
  });

  it("writes an address in the format the app wrote the other one in, so string comparisons hold", () => {
    expect(inFormatOf(in88(ALICE), BOB)).toBe(in88(BOB));
    expect(inFormatOf(ALICE, in88(BOB))).toBe(BOB);
    // A hex address carries no format, so the gateway's 42 is used.
    expect(inFormatOf(`0x${"01".repeat(32)}`, in88(BOB))).toBe(BOB);
  });
});

describe("chainReader", () => {
  it("reads an asset's symbol, name and decimals, and nothing for an asset without a symbol", async () => {
    const reader = chainReader("ws://127.0.0.1:9944", "VenueSettlement");
    expect(await reader.assetMeta(7n)).toEqual({ symbol: "VQ", name: "Venue Quote", decimals: 6 });
    expect(api.query.assets.metadata).toHaveBeenCalledWith(7n);
    chain.meta = { symbol: "", name: "", decimals: 0 };
    expect(await reader.assetMeta(8n)).toBeNull();
  });

  it("names a trading key's account in the key's own format, and nobody for an unknown key", async () => {
    const reader = chainReader("ws://127.0.0.1:9944", "VenueSettlement");
    chain.owner = { main: ALICE, scope: null };
    expect(await reader.ownerOf(in88(BOB))).toBe(in88(ALICE));
    chain.owner = null;
    expect(await reader.ownerOf(in88(BOB))).toBeNull();
  });

  it("lists an account's trading keys in the account's format, and none for an unregistered one", async () => {
    const reader = chainReader("ws://127.0.0.1:9944", "VenueSettlement");
    chain.record = { proxies: [BOB] };
    expect(await reader.proxiesOf(in88(ALICE))).toEqual([in88(BOB)]);
    chain.record = null;
    expect(await reader.proxiesOf(in88(ALICE))).toEqual([]);
  });

  it("counts what can leave: native free less frozen, an asset's balance, and 0 with no account", async () => {
    const reader = chainReader("ws://127.0.0.1:9944", "VenueSettlement");
    chain.held.set("7", 5_000_000n);
    const held = await reader.holdings(ALICE, [UNIT, VQ, { ...VQ, id: "local:9" }]);
    expect(held).toEqual(new Map([["native", 2], ["local:7", 5], ["local:9", 0]]));
    chain.native = { free: 1n, frozen: 5n };
    expect((await reader.holdings(ALICE, [UNIT])).get("native")).toBe(0);
  });

  it("opens one connection for every read", async () => {
    const reader = chainReader("ws://127.0.0.1:9944", "VenueSettlement");
    await Promise.all([reader.assetMeta(7n), reader.ownerOf(BOB), reader.proxiesOf(ALICE)]);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("names the setting when the chain has no such pallet", async () => {
    const reader = chainReader("ws://127.0.0.1:9944", "OtherPallet");
    await expect(reader.ownerOf(BOB)).rejects.toMatchObject({ kind: "config", message: expect.stringContaining("VENUE_PALLET") });
  });

  it("gives up on a read the node never answers, rather than waiting for ever", async () => {
    vi.useFakeTimers();
    const reader = chainReader("ws://127.0.0.1:9944", "VenueSettlement");
    chain.hang = true;
    const late = expect(reader.proxiesOf(ALICE)).rejects.toMatchObject({ kind: "network" });
    await vi.advanceTimersByTimeAsync(20_000);
    await late;
  });
});
