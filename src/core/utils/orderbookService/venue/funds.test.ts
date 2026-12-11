import { describe, expect, it } from "vitest";

import type { Asset } from "../types";
import type { ClaimRecord } from "./chain";
import { laneStatus, toDeposit, toPendingWithdrawal, toWithdrawal } from "./funds";

const VQ: Asset = { id: "local:7", ticker: "VQ", name: "Venue Quote", decimal: 6 };
const record = (o: Partial<ClaimRecord> = {}): ClaimRecord => ({
  status: "accepted",
  publicDispute: false,
  slowLaneOpensAt: 1300n,
  claimsClosed: false,
  claimed: false,
  fastLaneRoom: 0n,
  now: 1100n,
  ...o,
});

describe("laneStatus, in the order the pallet checks a claim", () => {
  it("pays at once while the fast lane has room for the whole amount", () => {
    expect(laneStatus(500n, record({ fastLaneRoom: 500n }))).toBe("READY: fast lane, paid at once");
    expect(laneStatus(501n, record({ fastLaneRoom: 500n }))).toMatch(/^WAITING: slow lane opens at block 1300 \(now 1100\)/);
  });

  it("pays on the slow lane from the block it opens", () => {
    expect(laneStatus(10n, record({ now: 1300n }))).toBe("READY: slow lane");
    expect(laneStatus(10n, record({ slowLaneOpensAt: null }))).toBe("WAITING: for the slow lane");
  });

  it("holds the open slow lane while a dispute could revoke the snapshot, never the fast lane (venue ruling 82)", () => {
    const held = record({ now: 1300n, disputePending: true });
    expect(laneStatus(10n, held)).toBe("DISPUTED: the slow lane waits for a dispute on an earlier snapshot");
    expect(laneStatus(10n, { ...held, fastLaneRoom: 10n })).toBe("READY: fast lane, paid at once");
    expect(laneStatus(10n, { ...held, now: 1100n })).toMatch(/^WAITING: slow lane opens at block 1300/);
  });

  it("under a public dispute pays only on the fast lane; under a signer's, nothing", () => {
    const disputed = record({ status: "disputed", publicDispute: true, now: 9999n });
    expect(laneStatus(10n, { ...disputed, fastLaneRoom: 10n })).toBe("READY: fast lane, paid at once");
    expect(laneStatus(10n, disputed)).toMatch(/^DISPUTED: the fast lane has no room/);
    expect(laneStatus(10n, record({ status: "disputed", fastLaneRoom: 10n }))).toMatch(/^DISPUTED: no lane pays/);
  });

  it("distinguishes paid, expired, revoked and unread leaves without inferring a return", () => {
    expect(laneStatus(10n, record({ claimed: true, status: "revoked" }))).toBe("CLAIMED");
    expect(laneStatus(10n, record({ status: "revoked" }))).toMatch(/^REVOKED/);
    const closed = record({ claimsClosed: true, fastLaneRoom: 10n });
    expect(laneStatus(10n, closed)).toMatch(/^EXPIRED:/);
    expect(laneStatus(10n, { ...closed, claimed: true })).toBe("CLAIMED");
    expect(laneStatus(10n, { ...closed, status: "revoked" })).toMatch(/^REVOKED:/);
    expect(laneStatus(10n, record({ status: null }))).toMatch(/^PENDING/);
  });
});

describe("rows", () => {
  it("shows a leaf in whole tokens with its snapshot and index, and no time or fee it does not have", () => {
    const leaf = { snapshot_id: 3, index: 1, asset: "local:7", amount: "2500000", accepted: true, status: "accepted" as const, slow_lane_opens_at: 1300 };
    const row = toWithdrawal(leaf, VQ, record({ fastLaneRoom: 10n ** 9n }));
    expect(row).toMatchObject({ txType: "WITHDRAW", amount: 2.5, snapshot_id: 3, index: 1, status: "READY: fast lane, paid at once" });
    expect(row.timestamp.getTime()).toBeNaN();
    expect(row.fee).toBeNaN();
  });

  it("shows a pending request and a deposit, applied or not", () => {
    expect(toPendingWithdrawal("1000000", VQ)).toMatchObject({ amount: 1, status: "PENDING: waiting for the next snapshot" });
    const deposit = { asset: "local:7", ingressNonce: 30n, amount: 5_000_000n };
    expect(toDeposit(deposit, VQ, 30n)).toMatchObject({ txType: "DEPOSIT", amount: 5, status: "CONFIRMED", stid: 30 });
    expect(toDeposit(deposit, VQ, 29n).status).toMatch(/^PENDING/);
  });
});

it("preserves the exact decimal for notices on deposits and both withdrawal sources", () => {
  const units = "9007199254740993000001";
  const leaf = { snapshot_id: 3, index: 1, asset: "local:7", amount: units, accepted: true, status: "accepted" as const, slow_lane_opens_at: 1300 };
  const deposit = { asset: "local:7", ingressNonce: 30n, amount: BigInt(units) };
  for (const tx of [toWithdrawal(leaf, VQ, record({})), toPendingWithdrawal(units, VQ), toDeposit(deposit, VQ, 30n)]) {
    expect(tx.amountText).toBe("9007199254740993.000001");
    expect(tx.amount).toBe(Number(tx.amountText));
  }
});

it("retains the exact deposit log nonce as decimal text", () => {
  const deposit = { asset: VQ.id, ingressNonce: 9007199254740993n, amount: 1n };
  expect(toDeposit(deposit, VQ, 30n).ingressNonce).toBe("9007199254740993");
});

it("carries the finalized deposit log block separately from the unknown deposit time", () => {
  const logReadBlock = "0x" + "de".repeat(32);
  const deposit = { asset: VQ.id, ingressNonce: 30n, amount: 1n, logReadBlock };
  const tx = toDeposit(deposit, VQ, 30n);
  expect(tx.logReadBlock).toBe(logReadBlock);
  expect(tx.ingressNonce).toBe("30");
  expect(tx.timestamp.getTime()).toBeNaN();
});
