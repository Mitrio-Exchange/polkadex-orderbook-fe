// @vitest-environment node
// Node, not jsdom: under jsdom util-crypto computes SS58 checksums wrongly (two Uint8Array realms).
import type { ApiPromise } from "@polkadot/api";
import { TypeRegistry } from "@polkadot/types";
import { cryptoWaitReady } from "@polkadot/util-crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { assetArg, claimRecord, exitChain, palletKey } from "./chain";
import { claimState } from "./claims";
import { exitProofs } from "./exit";
import V from "./fixtures/exit-proof-vectors.json";

/*
 * A node stood in for by polkadot.js's own codecs, typed as the pallet's storage is (types.rs), so
 * what this layer reads is what polkadot.js renders: camelCase fields, enums by name, bytes as hex,
 * numbers that turn to hex once large (UX learnings 7.9: a fake written from the real shape).
 */
const registry = new TypeRegistry();
registry.register({
  VenueAssetId: { _enum: { Native: "Null", Local: "u128" } },
  VenueSummary: {
    snapshotId: "u64",
    setId: "u64",
    lastIngressNonce: "u64",
    lastBlock: "u64",
    balanceRoot: "H256",
    orderLogHash: "H256",
    withdrawalsRoot: "H256",
    withdrawalCount: "u32",
    stateVersion: "u16",
    stateRoot: "H256",
  },
  VenueSnapshotRecord: {
    summary: "VenueSummary",
    acceptedAt: "u64",
    kind: { _enum: ["Operator", "Governance"] },
    status: { _enum: ["Accepted", "Disputed", "Revoked"] },
    signatures: "Vec<(u16, [u8; 65])>",
    slowLaneOpensAt: "u64",
    claimsClosed: "bool",
    signers: "Vec<u16>",
  },
  VenueEndpoints: { archiveUrl: "Bytes", tailUrl: "Bytes", frontendCid: "Bytes" },
  VenueDispute: {
    by: { _enum: { Public: "AccountId", Signer: { setId: "u64", index: "u16" } } },
    bond: "u128",
    openedAt: "u64",
    escalatedFrom: "Option<AccountId>",
  },
});
const make = (type: string, value?: unknown) => registry.createType(type, value);

const ALICE = V.exits[0].account;
const HEAD = `0x${"ab".repeat(32)}`;
const record = (over: Record<string, unknown> = {}) => ({
  summary: { snapshotId: 7, lastIngressNonce: V.last_ingress_nonce, balanceRoot: V.balance_root, withdrawalCount: 1 },
  acceptedAt: 30,
  kind: "Operator",
  status: "Accepted",
  slowLaneOpensAt: 80,
  claimsClosed: false,
  ...over,
});

const storage = (read: (...keys: unknown[]) => unknown, entries: unknown[] = []) =>
  Object.assign(vi.fn(async (...keys: unknown[]) => read(...keys)), { entries: vi.fn(async () => entries) });

// The pallet's storage for the vectors' snapshot 7: Alice's native deposit at ingress 12 is since it.
const pallet = (over: { snapshot?: unknown; dispute?: unknown; claimed?: unknown; archive?: string } = {}) => ({
  highestLive: storage(() => make("u64", 7)),
  snapshots: storage((id) => make("Option<VenueSnapshotRecord>", id === 7 ? (over.snapshot ?? record()) : null)),
  venueEndpoints: storage(() => make("VenueEndpoints", { archiveUrl: over.archive ?? "http://127.0.0.1:9100/archive" })),
  allowlist: storage(() => null, [
    [{ args: [make("VenueAssetId", "Native")] }, null],
    [{ args: [make("VenueAssetId", { Local: 7 })] }, null],
  ]),
  depositLog: storage((key) => {
    const [, asset] = key as [string, { Native?: null }];
    return make("Vec<(u64, u128)>", "Native" in asset ? [[12, 70]] : []);
  }),
  disputes: storage(() => make("Option<VenueDispute>", over.dispute ?? null)),
  claimedIndex: storage(() => make("Option<(AccountId, u64)>", over.claimed ?? null)),
  fastLanePaid: storage(() => make("u128", 100)),
  fastLaneBps: storage(() => make("u16", 500)),
  pool: storage(() => make("u128", 10_000)),
});

const node = (best = pallet(), finalised = pallet()) => {
  const at = vi.fn(async () => ({ query: { venueSettlement: finalised } }));
  const api = {
    isReady: Promise.resolve(),
    query: { venueSettlement: best, system: { number: vi.fn(async () => make("u32", 60)) } },
    rpc: { chain: { getFinalizedHead: vi.fn(async () => make("Hash", HEAD)) } },
    at,
  };
  return { api: api as unknown as ApiPromise, at, best, finalised };
};

beforeAll(async () => {
  await cryptoWaitReady();
});

describe("names, as polkadot.js and the pallet take them", () => {
  it("puts the pallet in lower camel case and an asset in the pallet's AssetId", () => {
    expect(palletKey("VenueSettlement")).toBe("venueSettlement");
    expect(assetArg("native")).toEqual({ Native: null });
    expect(assetArg("local:7")).toEqual({ Local: "7" });
    expect(() => assetArg("local:07")).toThrow(/not an asset/);
  });
});

describe("exitChain (pallet spec §18.14 ruling 76)", () => {
  it("reads the base, the archive's URL and every allowlisted asset's deposits at the finalised head", async () => {
    const { api, at, best, finalised } = node();
    const read = await exitChain(api, "VenueSettlement")(ALICE);
    expect(at).toHaveBeenCalledTimes(1);
    expect((at.mock.calls[0] as unknown as [{ toHex: () => string }])[0].toHex()).toBe(HEAD);
    expect(best.highestLive).not.toHaveBeenCalled();
    expect(finalised.depositLog).toHaveBeenCalledWith([ALICE, { Native: null }]);
    expect(finalised.depositLog).toHaveBeenCalledWith([ALICE, { Local: "7" }]);
    expect(read).toEqual({
      record: { governance: false, summary: { snapshot_id: 7, balance_root: V.balance_root, last_ingress_nonce: 9 } },
      archiveUrl: "http://127.0.0.1:9100/archive",
      logs: [
        { asset: "native", entries: [[12, "70"]] },
        { asset: "local:7", entries: [] },
      ],
    });
  });

  it("feeds exitProofs the vectors' own arguments, end to end", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(Buffer.from(V.ledger_scale.slice(2), "hex")));
    const args = await exitProofs({ chain: exitChain(node().api, "VenueSettlement"), account: ALICE, fetch });
    expect(JSON.stringify(args)).toBe(JSON.stringify(V.exits[0].arguments));
  });

  it("tells a governance base and an absent one apart, and names a wrong pallet", async () => {
    const governance = node(pallet(), pallet({ snapshot: record({ kind: "Governance" }) }));
    expect((await exitChain(governance.api, "VenueSettlement")(ALICE)).record?.governance).toBe(true);
    const none = pallet();
    none.highestLive = storage(() => make("u64", 0));
    expect((await exitChain(node(pallet(), none).api, "VenueSettlement")(ALICE)).record).toBeNull();
    await expect(exitChain(node().api, "OtherVenue")(ALICE)).rejects.toThrow(
      "the chain has no OtherVenue.highestLive: check VENUE_PALLET"
    );
  });
});

describe("claimRecord (pallet spec §18.14 ruling 74)", () => {
  const leaf = { snapshot_id: 7, index: 0, asset: "native" };

  it("reads the lanes as the pallet's verify_claim does, at the best block", async () => {
    const { api, best } = node();
    const r = await claimRecord(api, "VenueSettlement")(leaf);
    // FastLaneBps 500 of a pool of 10,000 is 500, less the 100 the lane has paid.
    expect(r).toEqual({
      status: "accepted",
      publicDispute: false,
      slowLaneOpensAt: 80n,
      claimsClosed: false,
      claimed: false,
      fastLaneRoom: 400n,
      now: 60n,
    });
    expect(best.fastLanePaid).toHaveBeenCalledWith(7, { Native: null });
    expect(claimState(400n, r)).toEqual({ state: "claiming", lane: "fast" });
    expect(claimState(401n, r)).toEqual({ state: "waiting", opensAt: 80n, now: 60n });
  });

  it("sees a leaf the verifiers claimed, and a public dispute from a signer's", async () => {
    const claimed = await claimRecord(node(pallet({ claimed: [ALICE, 3] })).api, "VenueSettlement")(leaf);
    expect(claimState(10n, claimed)).toEqual({ state: "claimed" });
    const disputed = { snapshot: record({ status: "Disputed" }) };
    const byPublic = pallet({ ...disputed, dispute: { by: { Public: ALICE }, bond: 5, openedAt: 40 } });
    const bySigner = pallet({ ...disputed, dispute: { by: { Signer: { setId: 1, index: 0 } }, bond: 0, openedAt: 40 } });
    expect(await claimRecord(node(byPublic).api, "VenueSettlement")(leaf)).toMatchObject({ status: "disputed", publicDispute: true });
    expect(await claimRecord(node(bySigner).api, "VenueSettlement")(leaf)).toMatchObject({ status: "disputed", publicDispute: false });
  });

  it("is pending while the chain holds no record of the snapshot", async () => {
    const r = await claimRecord(node().api, "VenueSettlement")({ ...leaf, snapshot_id: 8 });
    expect(r).toMatchObject({ status: null, slowLaneOpensAt: null });
    expect(claimState(10n, r)).toEqual({ state: "pending" });
  });
});
