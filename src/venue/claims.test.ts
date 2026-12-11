import { describe, expect, it } from "vitest";

import { claimState, claimableByHand, disputeThrough, type ClaimRecord } from "./claims";

// An accepted snapshot whose fast lane has room for 100 and whose slow lane opens at block 50.
const OPEN: ClaimRecord = {
  status: "accepted",
  publicDispute: false,
  slowLaneOpensAt: 50n,
  claimsClosed: false,
  claimed: false,
  fastLaneRoom: 100n,
  now: 40n,
};
const at = (over: Partial<ClaimRecord>, amount = 10n) => claimState(amount, { ...OPEN, ...over });

describe("a leaf's claim (api.md §7, pallet spec §18.14 ruling 74)", () => {
  it("the fixture is a leaf the fast lane pays now", () => {
    expect(at({})).toEqual({ state: "claiming", lane: "fast" });
  });

  it("is claiming automatically on whichever lane is open, and the user may also claim it by hand", () => {
    expect(at({}, 100n)).toEqual({ state: "claiming", lane: "fast" });
    expect(at({ now: 50n }, 101n)).toEqual({ state: "claiming", lane: "slow" });
    expect(claimableByHand(at({}))).toBe(true);
    expect(claimableByHand(at({ now: 51n }, 101n))).toBe(true);
  });

  it("reaches claimed from the chain's record, whoever claimed it, and then offers nothing", () => {
    for (const over of [{}, { status: "disputed" as const }, { claimsClosed: true }, { status: "revoked" as const }]) {
      expect(at({ ...over, claimed: true })).toEqual({ state: "claimed" });
    }
    expect(claimableByHand({ state: "claimed" })).toBe(false);
  });

  it("waits for the slow lane when the fast lane has no room, and says from which block", () => {
    expect(at({}, 101n)).toEqual({ state: "waiting", opensAt: 50n, now: 40n });
    expect(at({ slowLaneOpensAt: null }, 101n)).toEqual({ state: "waiting", opensAt: null, now: 40n });
    expect(claimableByHand(at({}, 101n))).toBe(false);
  });

  it("follows the pallet's order: revoked, unread, a signer's dispute, closed claims, then the lanes", () => {
    expect(at({ status: "revoked", claimsClosed: true })).toEqual({ state: "revoked" });
    expect(at({ status: null })).toEqual({ state: "pending" });
    expect(at({ status: "disputed", claimsClosed: true })).toEqual({ state: "disputed", bySigner: true });
    const closed = at({ claimsClosed: true });
    expect(closed).toEqual({ state: "expired" });
    expect(claimableByHand(closed)).toBe(false);
    // A public dispute leaves the fast lane open and holds the slow one, even once it would open.
    expect(at({ status: "disputed", publicDispute: true })).toEqual({ state: "claiming", lane: "fast" });
    expect(at({ status: "disputed", publicDispute: true, now: 60n }, 101n)).toEqual({ state: "disputed", bySigner: false });
    for (const state of ["revoked", "pending", "returned"] as const) expect(claimableByHand({ state })).toBe(false);
    expect(claimableByHand({ state: "disputed", bySigner: true })).toBe(false);
  });
});

describe("a dispute that could revoke the leaf's snapshot (pallet spec §18.14 ruling 82)", () => {
  it("holds the slow lane once it opens, never the fast lane, and offers no claim by hand", () => {
    expect(at({ now: 50n, disputePending: true }, 101n)).toEqual({ state: "held" });
    expect(at({ disputePending: true }, 101n)).toEqual({ state: "waiting", opensAt: 50n, now: 40n });
    expect(at({ disputePending: true })).toEqual({ state: "claiming", lane: "fast" });
    expect(claimableByHand({ state: "held" })).toBe(false);
  });

  it("left out, as a mock or an older chain leaves it, holds nothing", () => {
    expect(at({ now: 50n }, 101n)).toEqual({ state: "claiming", lane: "slow" });
    expect(at({ now: 50n, disputePending: false }, 101n)).toEqual({ state: "claiming", lane: "slow" });
  });

  it("is a dispute on the snapshot or an earlier one, within twice MaxRevokeSpan of the last accepted", () => {
    // 40 accepted and a span of 16: an upheld dispute revokes from snapshot 41 - 32 = 9 at the lowest.
    const chain = { snapshotNonce: 40, maxRevokeSpan: 16 };
    expect(disputeThrough(20, { ...chain, disputed: [] })).toBe(false);
    expect(disputeThrough(20, { ...chain, disputed: [20] })).toBe(true);
    expect(disputeThrough(20, { ...chain, disputed: [9] })).toBe(true);
    expect(disputeThrough(20, { ...chain, disputed: [8] })).toBe(false);
    expect(disputeThrough(20, { ...chain, disputed: [21, 30] })).toBe(false);
    // Early in a chain the reach starts at snapshot 1.
    expect(disputeThrough(3, { snapshotNonce: 4, maxRevokeSpan: 16, disputed: [1] })).toBe(true);
  });
});
