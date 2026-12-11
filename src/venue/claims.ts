// Where a withdrawal leaf's claim stands (api.md §7, pallet spec §18.14 ruling 74). The venue's
// verifiers claim every leaf whose lane is open, unsigned and without a fee, so a leaf reaches
// "claimed" with nothing asked of the user, and a claim by hand still works while a lane is open.
// Import-free.

// What the chain says about one leaf, the reads of the pallet's verify_claim (chain.ts): its
// snapshot's status and slow lane, whether claims closed, whether the leaf was paid, and the fast
// lane's room now. status is null while the chain holds no record of the snapshot. disputePending
// is ruling 82's hold on the slow lane (disputeThrough); left out, as by a mock, there is none.
export type ClaimRecord = {
  status: "accepted" | "disputed" | "revoked" | null;
  publicDispute: boolean;
  slowLaneOpensAt: bigint | null;
  claimsClosed: boolean;
  claimed: boolean;
  fastLaneRoom: bigint;
  now: bigint;
  disputePending?: boolean;
};

// Pallet spec §18.14 ruling 82, ensure_no_dispute_through: a dispute open on the snapshot, or on an
// earlier record that upheld could revoke it too (one within twice MaxRevokeSpan of the last
// accepted snapshot, SnapshotNonce), holds its slow lane; a dispute on a later record does not.
export const disputeThrough = (
  snapshotId: number,
  chain: { disputed: number[]; snapshotNonce: number; maxRevokeSpan: number }
): boolean => {
  const lowest = Math.max(1, chain.snapshotNonce + 1 - 2 * chain.maxRevokeSpan);
  return chain.disputed.some((id) => id >= lowest && id <= snapshotId);
};

// claimed   paid to the leaf's account, by the verifiers or by hand
// revoked   never claimable: governance's recovery snapshot holds it
// pending   the chain has not accepted its snapshot yet
// disputed  a signer's dispute closes both lanes; a public one holds the slow lane
// expired   claims closed without payment. A return to trading funds needs a separate record.
// returned  older callers may still pass this historical state to claimableByHand.
// claiming  a lane is open and the verifiers claim it within a few blocks: "claiming automatically"
// waiting   over the fast lane's room until the slow lane opens at opensAt; the verifiers claim it then
// held      the slow lane is open, but a dispute on an earlier snapshot could still revoke this one
//           (DisputePending): the verifiers claim it once governance rejects the dispute
export type ClaimState =
  | { state: "claimed" | "revoked" | "pending" | "expired" | "returned" | "held" }
  | { state: "disputed"; bySigner: boolean }
  | { state: "claiming"; lane: "fast" | "slow" }
  | { state: "waiting"; opensAt: bigint | null; now: bigint };

// In the order the pallet checks a claim (verify_claim).
export const claimState = (amount: bigint, r: ClaimRecord): ClaimState => {
  if (r.claimed) return { state: "claimed" };
  if (r.status === "revoked") return { state: "revoked" };
  if (r.status === null) return { state: "pending" };
  if (r.status === "disputed" && !r.publicDispute) return { state: "disputed", bySigner: true };
  if (r.claimsClosed) return { state: "expired" };
  if (amount <= r.fastLaneRoom) return { state: "claiming", lane: "fast" };
  if (r.status === "disputed") return { state: "disputed", bySigner: false };
  if (r.slowLaneOpensAt !== null && r.now >= r.slowLaneOpensAt) {
    return r.disputePending === true ? { state: "held" } : { state: "claiming", lane: "slow" };
  }
  return { state: "waiting", opensAt: r.slowLaneOpensAt, now: r.now };
};

// api.md §7 step 5: claim_withdrawal by hand, with the proof the gateway serves, pays only while a
// lane is open, which is when the verifiers are claiming it too.
export const claimableByHand = (s: ClaimState): boolean => s.state === "claiming";
