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
  native: { free: 3_000_000_000_000n, frozen: 1_000_000_000_000n, reserved: 0n as bigint | undefined },
  held: new Map<string, bigint>(),
  snapshot: { status: "Accepted", slowLaneOpensAt: 1240, claimsClosed: false } as Record<string, unknown> | null,
  dispute: null as Record<string, unknown> | null,
  // Venue ruling 82: the snapshots with an open dispute, and the last accepted one.
  disputed: [] as number[],
  nonce: 2,
  claimed: false,
  hang: false,
};
const answer = <T>(value: T): Promise<T> => (chain.hang ? new Promise<T>(() => undefined) : Promise.resolve(value));
const json = (value: unknown) => answer({ toJSON: () => value });
const text = (value: unknown) => ({ toString: () => String(value) });
const assetCodec = (type: "Native" | "Local", id?: number) => ({ type, value: text(id) });

const allowlist = Object.assign(vi.fn(), {
  entries: vi.fn(async () => [
    [{ args: [assetCodec("Native")] }, { toJSON: () => ({ cap: 1_000_000, enabled: true }) }],
    [{ args: [assetCodec("Local", 7)] }, { toJSON: () => ({ cap: "0x0de0b6b3a7640000", enabled: false }) }],
  ]),
});
const tx = (name: string) => vi.fn((...args: unknown[]) => ({ call: name, args }));
// Venue ruling 82: the chain at its finalised head, as exitRecord reads it (src/venue/README.md, "For
// an adapter, or a mock of this layer": halted, haltedSince, openDisputes and the constant exitDelay).
const exit = {
  halted: true as boolean,
  haltedSince: 50 as number | null,
  base: { kind: "Operator", status: "Accepted", slowLaneOpensAt: 80, claimsClosed: false } as Record<string, unknown> | null,
  openDisputes: 0,
};
const headHash = "0x" + "ab".repeat(32);
const head = { toHex: () => headHash };
const finalised = {
  query: {
    system: { number: vi.fn(() => answer(text(58))) },
    venueSettlement: {
      depositLog: vi.fn(([, asset]: [string, unknown]) =>
        answer(JSON.stringify(asset) === JSON.stringify({ Local: "7" }) ? [[text(5), text(2_000_000)], [text(9), text(1)]] : [[text(4), text(25)]])
      ),
      highestLive: vi.fn(() => answer(text(7))),
      snapshotNonce: vi.fn(() => answer(text(chain.nonce))),
      halted: vi.fn(() => json(exit.halted)),
      haltedSince: vi.fn(() => json(exit.haltedSince)),
      venueEndpoints: vi.fn(() => json({ archiveUrl: "0x" + Buffer.from("https://archive.example/venue").toString("hex") })),
      snapshots: vi.fn((_id: number) => json(exit.base)),
      openDisputes: vi.fn(() => answer(text(exit.openDisputes))),
    },
  },
  consts: { venueSettlement: { exitDelay: text(5), venueId: text(3) } },
};
const api = {
  // As polkadot.js does, readiness resolves to the api itself.
  get isReady(): Promise<unknown> {
    return Promise.resolve(api);
  },
  on: vi.fn(),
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
        answer({ data: {
          free: { toBigInt: () => chain.native.free }, frozen: { toBigInt: () => chain.native.frozen },
          reserved: chain.native.reserved === undefined ? undefined : { toBigInt: () => chain.native.reserved },
        } })
      ),
      number: vi.fn(() => answer(text(1100))),
    },
    venueSettlement: {
      proxyOwner: vi.fn((_proxy: string) => json(chain.owner)),
      accounts: vi.fn((_main: string) => json(chain.record)),
      allowlist,
      depositLog: vi.fn(([, asset]: [string, unknown]) =>
        answer(JSON.stringify(asset) === JSON.stringify({ Local: "7" }) ? [[text(5), text(2_000_000)], [text(9), text(1)]] : [])
      ),
      snapshots: vi.fn((_id: number) => json(chain.snapshot)),
      disputes: Object.assign(
        vi.fn((_id: number) => json(chain.dispute)),
        { keys: vi.fn(() => answer(chain.disputed.map((id) => ({ args: [text(id)] })))) }
      ),
      snapshotNonce: vi.fn(() => answer(text(chain.nonce))),
      claimedIndex: vi.fn((_id: number, _index: number) => answer({ isNone: !chain.claimed })),
      fastLanePaid: vi.fn((_id: number, _asset: unknown) => answer(text(100))),
      fastLaneBps: vi.fn(() => answer(text(1000))),
      pool: vi.fn((_asset: unknown) => answer(text(5000))),
    },
  },
  genesisHash: {toHex: () => "0x" + "11".repeat(32)},
  consts: { venueSettlement: { venueId: text(3), maxRevokeSpan: text(16) } },
  rpc: { chain: { getFinalizedHead: vi.fn(() => answer(head)) } },
  at: vi.fn((_hash: string | typeof head) => answer(finalised)),
  tx: {
    venueSettlement: {
      register: tx("register"),
      addProxy: tx("addProxy"),
      removeProxy: tx("removeProxy"),
      deposit: tx("deposit"),
      claimWithdrawal: tx("claimWithdrawal"),
    },
  },
};
const made = vi.fn();
vi.mock("@polkadot/api", () => ({
  ApiPromise: vi.fn(function (options: unknown) {
    made(options);
    return api;
  }),
  WsProvider: vi.fn(),
}));

const { assetArg, batches, chainConnection, chainReader, existentialDeposit, inFormatOf, palletKey } = await import("./chain");
const { CHAIN_TYPES } = await import("./bareExtrinsic");

const ALICE = "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY";
const BOB = "5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty";
const in88 = (address: string) => encodeAddress(decodeAddress(address), 88);
const UNIT: Asset = { id: "native", ticker: "Unit", name: "Unit", decimal: 12 };
const VQ: Asset = { id: "local:7", ticker: "VQ", name: "Venue Quote", decimal: 6 };
// Each test reaches its own node, since connections are kept per endpoint for the whole app.
let node = 0;
const identity = {genesisHash: "0x" + "11".repeat(32), venueId: 3};
const reader = (pallet = "VenueSettlement") => chainReader(`ws://node-${(node += 1)}`, {...identity, pallet});

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(chain, {
    meta: { symbol: "VQ", name: "Venue Quote", decimals: 6 },
    owner: null,
    record: null,
    native: { free: 3_000_000_000_000n, frozen: 1_000_000_000_000n, reserved: 0n },
    held: new Map(),
    snapshot: { status: "Accepted", slowLaneOpensAt: 1240, claimsClosed: false },
    dispute: null,
    disputed: [],
    nonce: 2,
    claimed: false,
    hang: false,
  });
  Object.assign(exit, {
    halted: true,
    haltedSince: 50,
    base: { kind: "Operator", status: "Accepted", slowLaneOpensAt: 80, claimsClosed: false },
    openDisputes: 0,
  });
});
afterEach(() => vi.useRealTimers());

describe("names and formats", () => {
  it("finds a pallet under polkadot.js's lower camel name", () => {
    expect(palletKey("VenueSettlement")).toBe("venueSettlement");
  });

  it("writes an address in the format the app wrote the other one in, so string comparisons hold", () => {
    expect(inFormatOf(in88(ALICE), BOB)).toBe(in88(BOB));
    expect(inFormatOf(ALICE, in88(BOB))).toBe(BOB);
    // A hex address carries no format, so the gateway's 42 is used.
    expect(inFormatOf(`0x${"01".repeat(32)}`, in88(BOB))).toBe(BOB);
  });

  it("names an asset as the pallet's AssetId, and refuses what is not one", () => {
    expect(assetArg("native")).toEqual({ Native: null });
    expect(assetArg("local:7")).toEqual({ Local: "7" });
    expect(() => assetArg("local:07")).toThrow(/not an asset/);
  });
});

describe("the reads", () => {
  it("reads an asset's symbol, name and decimals, and nothing for an asset without a symbol", async () => {
    const { reader: r } = reader();
    expect(await r.assetMeta(7n)).toEqual({ symbol: "VQ", name: "Venue Quote", decimals: 6 });
    chain.meta = { symbol: "", name: "", decimals: 0 };
    expect(await r.assetMeta(8n)).toBeNull();
  });

  it("names a trading key's account in the key's own format, and lists an account's keys in its", async () => {
    const { reader: r } = reader();
    chain.owner = { main: ALICE, scope: null };
    expect(await r.ownerOf(in88(BOB))).toBe(in88(ALICE));
    chain.record = { proxies: [BOB], registeredAt: 997 };
    expect(await r.proxiesOf(in88(ALICE))).toEqual([in88(BOB)]);
    expect(await r.registered(ALICE)).toBe(true);
    chain.owner = null;
    chain.record = null;
    expect(await r.ownerOf(in88(BOB))).toBeNull();
    expect(await r.proxiesOf(in88(ALICE))).toEqual([]);
    expect(await r.registered(ALICE)).toBe(false);
  });

  it("lists the pallet's registry, with each asset's cap and whether it takes deposits", async () => {
    const { reader: r } = reader();
    expect(await r.allowlist()).toEqual([
      { asset: "native", cap: 1_000_000n, enabled: true },
      { asset: "local:7", cap: 1_000_000_000_000_000_000n, enabled: false },
    ]);
  });

  it("counts what can leave: native free less frozen, an asset's balance, and 0 with no account", async () => {
    const { reader: r } = reader();
    chain.held.set("7", 5_000_000n);
    const held = await r.holdings(ALICE, [UNIT, VQ, { ...VQ, id: "local:9" }]);
    expect(held).toEqual(new Map([["native", "2"], ["local:7", "5"], ["local:9", "0"]]));
    chain.native = { free: 1n, frozen: 5n, reserved: 0n };
    expect((await r.holdings(ALICE, [UNIT])).get("native")).toBe("0");
  });

  it("pins all assets to the same finalized deposit log and takes a fresh block on refresh", async () => {
    const { reader: r } = reader();
    const nextHash = "0x" + "cd".repeat(32);
    api.rpc.chain.getFinalizedHead.mockResolvedValueOnce(head).mockResolvedValueOnce({ toHex: () => nextHash });
    try {
      for (const logReadBlock of [headHash, nextHash]) {
        expect(await r.depositLog(ALICE, ["native", "local:7"])).toEqual([
          { asset: "native", ingressNonce: 4n, amount: 25n, logReadBlock },
          { asset: "local:7", ingressNonce: 5n, amount: 2_000_000n, logReadBlock },
          { asset: "local:7", ingressNonce: 9n, amount: 1n, logReadBlock },
        ]);
      }
      expect(api.rpc.chain.getFinalizedHead).toHaveBeenCalledTimes(2);
      expect(api.at.mock.calls.map(([hash]) => typeof hash === "string" ? hash : hash.toHex())).toEqual([headHash, nextHash]);
      expect(finalised.query.venueSettlement.depositLog.mock.calls.map(([key]) => key)).toEqual([
        [ALICE, { Native: null }], [ALICE, { Local: "7" }], [ALICE, { Native: null }], [ALICE, { Local: "7" }],
      ]);
      expect(api.query.venueSettlement.depositLog).not.toHaveBeenCalled();
    } finally {
      api.rpc.chain.getFinalizedHead.mockReset();
    }
  });

  it.each(["finalized head", "finalized state", "second asset"])("rejects the deposit log if the %s read fails", async stage => {
    const { reader: r } = reader();
    const problem = new Error("node read failed");
    const read = finalised.query.venueSettlement.depositLog;
    try {
      if (stage === "finalized head") api.rpc.chain.getFinalizedHead.mockRejectedValueOnce(problem);
      if (stage === "finalized state") api.at.mockRejectedValueOnce(problem);
      if (stage === "second asset") read.mockResolvedValueOnce([[text(4), text(25)]]).mockRejectedValueOnce(problem);
      await expect(r.depositLog(ALICE, ["native", "local:7"])).rejects.toThrow("node read failed");
      expect(api.query.venueSettlement.depositLog).not.toHaveBeenCalled();
    } finally {
      api.rpc.chain.getFinalizedHead.mockReset();
      api.at.mockReset();
      read.mockReset();
    }
  });

  it("reads a leaf's claim record: status, slow lane, paid or not, and the fast lane's room", async () => {
    const { reader: r } = reader();
    // FastLaneBps 1000 of a pool of 5000 is a cap of 500, of which the lane has paid 100.
    expect(await r.claimRecord({ snapshotId: 2, index: 0, asset: "native" })).toEqual({
      status: "accepted",
      publicDispute: false,
      slowLaneOpensAt: 1240n,
      claimsClosed: false,
      claimed: false,
      fastLaneRoom: 400n,
      now: 1100n,
      disputePending: false,
    });
    expect(api.query.venueSettlement.claimedIndex).toHaveBeenCalledWith(2, 0);
    chain.snapshot = { status: "Disputed", slowLaneOpensAt: 1240, claimsClosed: true };
    chain.dispute = { by: { public: ALICE }, bond: 1 };
    chain.claimed = true;
    expect(await r.claimRecord({ snapshotId: 2, index: 0, asset: "native" })).toMatchObject({
      status: "disputed",
      publicDispute: true,
      claimsClosed: true,
      claimed: true,
    });
    chain.snapshot = null;
    expect((await r.claimRecord({ snapshotId: 3, index: 0, asset: "native" })).status).toBeNull();
  });

  it.each([undefined, "false", 0])("refuses an unreadable live collection marker (%s)", async isNone => {
    api.query.venueSettlement.claimedIndex.mockResolvedValueOnce({ isNone } as never);
    await expect(reader().reader.claimRecord({ snapshotId: 2, index: 0, asset: "native" })).rejects.toThrow();
  });

  it("sees a dispute on an earlier snapshot holding the slow lane, and none on a later one (venue ruling 82)", async () => {
    const { reader: r } = reader();
    chain.disputed = [1];
    expect((await r.claimRecord({ snapshotId: 2, index: 0, asset: "native" })).disputePending).toBe(true);
    chain.disputed = [3];
    expect((await r.claimRecord({ snapshotId: 2, index: 0, asset: "native" })).disputePending).toBe(false);
  });

  it("names the setting when the chain has no such pallet", async () => {
    const { reader: r } = reader("OtherPallet");
    await expect(r.ownerOf(BOB)).rejects.toMatchObject({ kind: "config", message: expect.stringContaining("VENUE_PALLET") });
  });

  it("gives up on a read the node never answers, rather than waiting for ever", async () => {
    vi.useFakeTimers();
    const { reader: r } = reader();
    chain.hang = true;
    const late = expect(r.proxiesOf(ALICE)).rejects.toMatchObject({ kind: "network" });
    await vi.advanceTimersByTimeAsync(20_000);
    await late;
  });
});

describe("the calls the funding wallet signs", () => {
  it("builds each call with the pallet's own argument forms", async () => {
    const { calls } = reader();
    expect(await calls.register()).toEqual({ call: "register", args: [] });
    expect(await calls.addProxy(BOB)).toEqual({ call: "addProxy", args: [BOB, null] });
    expect(await calls.removeProxy(BOB)).toEqual({ call: "removeProxy", args: [BOB] });
    expect(await calls.deposit("local:7", 2_000_000n)).toEqual({ call: "deposit", args: [{ Local: "7" }, "2000000"] });
    expect(await calls.claimWithdrawal(2, "0xleaf", ["0xa", "0xb"])).toEqual({
      call: "claimWithdrawal",
      args: [2, "0xleaf", ["0xa", "0xb"]],
    });
  });

  it("batches calls into one only where the runtime has utility.batchAll", async () => {
    const { calls } = reader();
    const pair = [await calls.register(), await calls.addProxy(BOB)];
    // The testnet's runtime has no Utility pallet.
    expect(batches(api as never)).toBe(false);
    expect(await calls.batch(pair)).toBeNull();
    Object.assign(api.tx, { utility: { batchAll: tx("batchAll") } });
    try {
      expect(batches(api as never)).toBe(true);
      expect(await calls.batch(pair)).toEqual({ call: "batchAll", args: [pair] });
    } finally {
      delete (api.tx as { utility?: unknown }).utility;
    }
    expect(batches(undefined)).toBe(false);
  });
});

describe("the existential deposit", () => {
  it("is the chain's constant in whole native tokens, and unknown before the metadata is in", () => {
    const withConstant = { consts: { balances: { existentialDeposit: text(1_000_000_000) } } };
    expect(existentialDeposit(withConstant as never, 12)).toBe(0.001);
    expect(existentialDeposit({ consts: {} } as never, 12)).toBeNull();
    expect(existentialDeposit(undefined, 12)).toBeNull();
  });
});

describe("the connection", () => {
  it("is one per endpoint for every read and call, whoever asks", async () => {
    const url = `ws://node-${(node += 1)}`;
    const { reader: r, calls } = chainReader(url, {...identity, pallet: "VenueSettlement"});
    await Promise.all([r.assetMeta(7n), r.ownerOf(BOB), calls.register()]);
    expect(chainConnection(url)).toBe(api);
    expect(made).toHaveBeenCalledTimes(1);
    // Every block of the chain opens with a bare version 5 inherent (bareExtrinsic.ts).
    expect(made).toHaveBeenCalledWith(expect.objectContaining({ types: CHAIN_TYPES }));
  });
});

it("reads total native holdings and spendable funds from one account observation", async () => {
  const { reader: r } = reader();
  chain.native = { free: 9_007_199_254_740_993_000_000_000_007n, frozen: 5n, reserved: 11n };
  chain.held.set("7", 1_000_001n);
  const wallet = await r.walletHoldings(ALICE, [UNIT, VQ]);
  expect(wallet.total.get("native")).toBe("9007199254740993.000000000018");
  expect(wallet.spendable.get("native")).toBe("9007199254740993.000000000002");
  expect(wallet.total.get(VQ.id)).toBe("1.000001");
  expect(wallet.spendable.get(VQ.id)).toBe("1.000001");
  expect(api.query.system.account).toHaveBeenCalledTimes(1);
});

it("leaves the native total unknown if reserved is missing while keeping spendable funds", async () => {
  const { reader: r } = reader();
  chain.native.reserved = undefined;
  const wallet = await r.walletHoldings(ALICE, [UNIT]);
  expect(wallet.total.has("native")).toBe(false);
  expect(wallet.spendable.get("native")).toBe("2");
});

it("keeps the native total when the frozen field is unavailable", async () => {
  const { reader: r } = reader();
  api.query.system.account.mockResolvedValueOnce({ data: {
    free: { toBigInt: () => 4n }, reserved: { toBigInt: () => 1n },
  } } as never);
  const wallet = await r.walletHoldings(ALICE, [UNIT]);
  expect(wallet.total.get("native")).toBe("0.000000000005");
  expect(wallet.spendable.has("native")).toBe(false);
});

it.each([[-1n, 4n], [(1n << 128n) - 1n, 4n]])("withholds invalid or overflowing native totals for reserved %s", async (reserved, free) => {
  const { reader: r } = reader();
  chain.native = { reserved, free, frozen: 1n };
  const result = await r.walletHoldings(ALICE, [UNIT]);
  expect(result.total.has("native")).toBe(false);
  expect(result.spendable.get("native")).toBe("0.000000000003");
});

it("includes the maximum native total and clamps the unlocked amount at zero", async () => {
  const { reader: r } = reader();
  chain.native = { free: 1n, reserved: (1n << 128n) - 2n, frozen: 5n };
  const result = await r.walletHoldings(ALICE, [UNIT]);
  expect(result.total.get("native")).toBe("340282366920938463463374607.431768211455");
  expect(result.spendable.get("native")).toBe("0");
});

it("preserves local holdings when a native free amount is invalid", async () => {
  const { reader: r } = reader();
  chain.native = { free: -1n, reserved: 3n, frozen: 0n };
  chain.held.set("7", 7n);
  const result = await r.walletHoldings(ALICE, [UNIT, VQ]);
  expect(result.spendable.has("native")).toBe(false);
  expect(result.total.has("native")).toBe(false);
  expect(result.total.get(VQ.id)).toBe("0.000007");
});
it("keeps every smallest unit when reading a large chain balance", async () => {
  const { reader: r } = reader();
  chain.held.set("7", 9007199254740993000001n);
  expect((await r.holdings(ALICE, [VQ])).get("local:7")).toBe("9007199254740993.000001");
});

describe("the forced exit's record (venue ruling 82, sprint 10)", () => {
  it("reads it at the finalised head through the venue layer's exitRecord", async () => {
    const { reader: r } = reader();
    expect(await r.exitRecord()).toEqual({
      halted: true,
      haltedSince: 50n,
      exitDelay: 5n,
      base: { snapshotId: 7, governance: false, status: "accepted", slowLaneOpensAt: 80n },
      openDisputes: 0,
      now: 58n,
    });
    expect(api.at).toHaveBeenCalledWith(head);
    expect(finalised.query.venueSettlement.snapshots).toHaveBeenCalledWith(7);
    // Not the best block's storage: the exit is decided at the finalised head.
    expect(api.query.venueSettlement.snapshots).not.toHaveBeenCalled();
  });

  it("reads a running venue and an open dispute as they stand", async () => {
    Object.assign(exit, { halted: false, haltedSince: null, openDisputes: 2 });
    expect(await reader().reader.exitRecord()).toMatchObject({ halted: false, haltedSince: null, openDisputes: 2 });
  });

  // Review of sprint 10: the pallet is there but from before ruling 82, with no ExitDelay and no
  // HaltedSince. The read fails with a config error, which the service says as unavailable.
  it("fails as config on a runtime from before ruling 82, with the pallet but no exit storage", async () => {
    const { exitDelay } = finalised.consts.venueSettlement;
    const { haltedSince } = finalised.query.venueSettlement;
    delete (finalised.consts.venueSettlement as Partial<typeof finalised.consts.venueSettlement>).exitDelay;
    try {
      await expect(reader().reader.exitRecord()).rejects.toMatchObject({ kind: "config", message: expect.stringContaining("exitDelay") });
      delete (finalised.query.venueSettlement as Partial<typeof finalised.query.venueSettlement>).haltedSince;
      await expect(reader().reader.exitRecord()).rejects.toMatchObject({ kind: "config", message: expect.stringContaining("haltedSince") });
    } finally {
      finalised.consts.venueSettlement.exitDelay = exitDelay;
      finalised.query.venueSettlement.haltedSince = haltedSince;
    }
    // Twin: with both back, the same reader reads the record.
    expect(await reader().reader.exitRecord()).toMatchObject({ exitDelay: 5n, haltedSince: 50n });
  });

  it("names the setting when the chain has no such pallet", async () => {
    await expect(reader("OtherPallet").reader.exitRecord()).rejects.toMatchObject({
      kind: "config",
      message: expect.stringContaining("VENUE_PALLET"),
    });
  });
});

it.each([{...identity, venueId: 4}, {...identity, genesisHash: "0x" + "22".repeat(32)}])("refuses to prepare a call or read balances on a mismatched RPC", async expected => {
  const connected = chainReader("ws://fixture-node", {...expected, pallet: "VenueSettlement"});
  await expect(connected.calls.register()).rejects.toMatchObject({kind: "config"});
  await expect(connected.reader.assetMeta(7n)).rejects.toMatchObject({kind: "config"});
  await expect(connected.reader.exitRecord()).rejects.toMatchObject({kind: "config"});
});

describe("finalized trade snapshot", () => {
  const target = { genesis: identity.genesisHash, snapshotId: "9007199254740993", blockNumber: "31" };
  const outcomesRoot = "0x" + "37".repeat(32);
  const summary = { snapshotId: "0x0020000000000001", outcomesRoot };
  const record = { summary, acceptedAt: 31, kind: "Operator", status: "Accepted" };

  it("finds operator record numbers from a single finalized head without an index or a supplied ID", async () => {
    chain.nonce = 3;
    const storage = finalised.query.venueSettlement.snapshots;
    storage.mockImplementationOnce(() => json({ ...record, summary: { ...summary, snapshotId: "3" } }))
      .mockImplementationOnce(() => json({ ...record, kind: "Governance", summary: { ...summary, snapshotId: "2" } }))
      .mockImplementationOnce(() => json({ ...record, status: "Revoked", summary: { ...summary, snapshotId: "1" } }));
    try {
      const page = await reader().reader.tradeSnapshotPage({ genesis: target.genesis });
      expect(page).toMatchObject({ first: "3", last: "1", finalizedHeight: "58", finalizedHash: headHash,
        records: [{ snapshotId: "3", blockNumber: "31", outcomesRoot, status: "accepted" },
          { snapshotId: "1", status: "revoked" }] });
      expect(finalised.query.venueSettlement.snapshotNonce).toHaveBeenCalledOnce();
      expect(storage.mock.calls.map(([id]) => id)).toEqual(["3", "2", "1"]);
      expect(api.query.venueSettlement.snapshots).not.toHaveBeenCalled();
      expect(finalised.query.venueSettlement.venueEndpoints).not.toHaveBeenCalled();
    } finally { storage.mockReset().mockImplementation(() => json(exit.base)); }
  });

  it("scans at most eight record numbers per action and pages older without rounding u64 IDs", async () => {
    const highest = "18446744073709551615";
    const cells = finalised.query.venueSettlement;
    const read = reader().reader;
    cells.snapshotNonce.mockResolvedValue(text(highest));
    cells.snapshots.mockImplementation(() => json(null));
    try {
      const top = await read.tradeSnapshotPage({ genesis: target.genesis });
      expect(top).toMatchObject({ first: highest, last: "18446744073709551608", records: [] });
      expect(cells.snapshots).toHaveBeenCalledTimes(8);
      expect(cells.snapshots).toHaveBeenNthCalledWith(1, highest);
      const older = await read.tradeSnapshotPage({ genesis: target.genesis, before: top.last! });
      expect(older).toMatchObject({ first: "18446744073709551607", last: "18446744073709551600" });
      expect(cells.snapshots).toHaveBeenCalledTimes(16);
    } finally {
      cells.snapshotNonce.mockReset().mockImplementation(() => answer(text(chain.nonce)));
      cells.snapshots.mockReset().mockImplementation(() => json(exit.base));
    }
  });

  it("bounds a stalled lookup for the latest finalized records", async () => {
    vi.useFakeTimers(); chain.hang = true;
    const result = expect(reader().reader.tradeSnapshotPage({ genesis: target.genesis })).rejects.toThrow(/did not answer/);
    await vi.advanceTimersByTimeAsync(20001);
    await result;
  });

  it("reports an empty venue tip without querying record zero", async () => {
    chain.nonce = 0;
    expect(await reader().reader.tradeSnapshotPage({ genesis: target.genesis })).toMatchObject({ first: null, last: null, records: [] });
    expect(finalised.query.venueSettlement.snapshots).not.toHaveBeenCalled();
  });

  it.each(["00", "0", "1", "18446744073709551616", "7"])("rejects an invalid discovery cursor %s", async before => {
    await expect(reader().reader.tradeSnapshotPage({ genesis: target.genesis, before })).rejects.toThrow();
    expect(finalised.query.venueSettlement.snapshots).not.toHaveBeenCalled();
  });

  it("checks the discovery network, operator data and finalized height even on an empty page", async () => {
    const read = reader().reader;
    await expect(read.tradeSnapshotPage({ genesis: headHash })).rejects.toThrow();
    expect(finalised.query.venueSettlement.snapshotNonce).not.toHaveBeenCalled();
    exit.base = { ...record, summary: { ...summary, snapshotId: "1" } };
    await expect(read.tradeSnapshotPage({ genesis: target.genesis })).rejects.toThrow();
    finalised.query.venueSettlement.snapshotNonce.mockResolvedValueOnce(text("02"));
    await expect(read.tradeSnapshotPage({ genesis: target.genesis })).rejects.toThrow();
    chain.nonce = 0;
    finalised.query.system.number.mockResolvedValueOnce(text("bad"));
    await expect(read.tradeSnapshotPage({ genesis: target.genesis })).rejects.toThrow();
  });

  it("discovers the accepted block from finalized storage when a wallet supplies only the snapshot number", async () => {
    exit.base = record;
    const found = await reader().reader.tradeSnapshotAnchor({ genesis: target.genesis, snapshotId: target.snapshotId }, { archive: true });
    expect(found).toMatchObject({ snapshotId: target.snapshotId, blockNumber: "31", finalizedHash: headHash, finalizedHeight: "58", outcomesRoot });
    expect(finalised.query.venueSettlement.snapshots).toHaveBeenCalledWith(target.snapshotId);
  });

  it.each([null, "broken", 9007199254740992, 59])("rejects an invalid discovered acceptance block (%s)", async acceptedAt => {
    exit.base = { ...record, acceptedAt } as typeof exit.base;
    await expect(reader().reader.tradeSnapshotAnchor({ genesis: target.genesis, snapshotId: target.snapshotId })).rejects.toThrow();
    expect(finalised.query.venueSettlement.snapshots).toHaveBeenCalledWith(target.snapshotId);
  });

  it.each(["Accepted", "Revoked", "Disputed"])("pins a %s operator record and height to the same finalized hash", async status => {
    exit.base = { ...record, status };
    const result = await reader().reader.tradeSnapshotAnchor(target);
    expect(api.at).toHaveBeenCalledWith(head);
    expect(finalised.query.venueSettlement.snapshots).toHaveBeenCalledWith(target.snapshotId);
    expect(api.query.venueSettlement.snapshots).not.toHaveBeenCalled();
    expect(result).toEqual({ snapshotId: target.snapshotId, blockNumber: "31", finalizedHash: headHash,
      finalizedHeight: "58", outcomesRoot, status: status.toLowerCase(), governance: false });
  });

  it.each([
    ["missing record", null],
    ["governance", { ...record, kind: "Governance" }],
    ["unknown status", { ...record, status: "Pending" }],
    ["wrong acceptance height", { ...record, acceptedAt: 32 }],
    ["unsafe JSON integer", { ...record, summary: { ...summary, snapshotId: 9007199254740992 } }],
    ["another snapshot", { ...record, summary: { ...summary, snapshotId: "9007199254740992" } }],
    ["short root", { ...record, summary: { ...summary, outcomesRoot: "0x12" } }],
  ])("rejects %s", async (_name, value) => {
    exit.base = value as typeof exit.base;
    await expect(reader().reader.tradeSnapshotAnchor(target)).rejects.toThrow();
  });

  it.each([{ ...target, genesis: headHash }, { ...target, snapshotId: "01" },
    { ...target, blockNumber: "18446744073709551616" }])("refuses an incompatible indexed reference before storage", async input => {
    await expect(reader().reader.tradeSnapshotAnchor(input)).rejects.toThrow();
    expect(finalised.query.venueSettlement.snapshots).not.toHaveBeenCalled();
  });

  it("reads the archive directory from the same finalized venue only for a requested trade file", async () => {
    exit.base = record;
    const chain = reader().reader;
    await chain.tradeSnapshotAnchor(target);
    expect(finalised.query.venueSettlement.venueEndpoints).not.toHaveBeenCalled();
    const result = await chain.tradeSnapshotAnchor(target, { archive: true });
    expect(result.archiveUrl).toBe("https://archive.example/venue");
    expect(finalised.query.venueSettlement.venueEndpoints).toHaveBeenCalledTimes(1);
    expect(api.at).toHaveBeenCalledWith(head);
  });

  it("rejects a rounded codec number even when the requested text equals its rounded value", async () => {
    exit.base = { ...record, summary: { ...summary, snapshotId: 9007199254740992 } };
    await expect(reader().reader.tradeSnapshotAnchor({ ...target, snapshotId: "9007199254740992" })).rejects.toThrow();
  });

  it("bounds a stalled finalized trade snapshot lookup", async () => {
    vi.useFakeTimers();
    chain.hang = true;
    const rejection = expect(reader().reader.tradeSnapshotAnchor(target)).rejects.toThrow(/did not answer/);
    await vi.advanceTimersByTimeAsync(20001);
    await rejection;
  });

  it("rejects a finalized runtime for another venue", async () => {
    api.at.mockResolvedValueOnce({ ...finalised, consts: { venueSettlement: { ...finalised.consts.venueSettlement, venueId: text(4) } } });
    exit.base = record;
    await expect(reader().reader.tradeSnapshotAnchor(target)).rejects.toThrow();
    expect(finalised.query.venueSettlement.snapshots).not.toHaveBeenCalled();
  });

  it("rejects an acceptance after the finalized height or an invalid finalized hash", async () => {
    exit.base = record;
    finalised.query.system.number.mockResolvedValueOnce(text(30));
    await expect(reader().reader.tradeSnapshotAnchor(target)).rejects.toThrow();
    api.rpc.chain.getFinalizedHead.mockResolvedValueOnce({ toHex: () => "0x12" });
    await expect(reader().reader.tradeSnapshotAnchor(target)).rejects.toThrow();
  });
});
