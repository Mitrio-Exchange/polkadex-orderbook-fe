// When the forced exit opens, and why the chain refuses it until then (pallet spec §18.14 ruling 82,
// the pallet's exit_base): a halt ExitDelay blocks old, HighestLive an accepted operator snapshot
// whose dispute window has passed, and no dispute open on any record. Import-free apart from types.
import type { ExitRefusal } from "./errors";

// What the chain holds at its finalised head (chain.ts exitRecord): haltedSince is null while the
// venue runs, base is Snapshots(HighestLive), null when the chain holds no such record.
export type ExitRecord = {
  halted: boolean;
  haltedSince: bigint | null;
  exitDelay: bigint;
  base: {
    snapshotId: number;
    governance: boolean;
    status: "accepted" | "disputed" | "revoked" | null;
    slowLaneOpensAt: bigint;
  } | null;
  openDisputes: number;
  now: bigint;
};

// open    exit(snapshotId, account, asset, leaf) pays now
// closed  refusals: every bar that stands, in the pallet's order, the first what exit is refused
//         with now; opensAt: the block the exit opens at when only time bars it, else null (the
//         venue runs, the base is not one an exit can use, or a dispute must be resolved first)
export type ExitGate =
  | { state: "open"; snapshotId: number }
  | { state: "closed"; refusals: ExitRefusal[]; opensAt: bigint | null; now: bigint };

export const exitGate = (r: ExitRecord): ExitGate => {
  if (!r.halted) return { state: "closed", refusals: ["NotHalted"], opensAt: null, now: r.now };
  const base = r.base && !r.base.governance && r.base.status === "accepted" ? r.base : null;
  // A halt with no recorded start counts from block 0, as the pallet's halted_for counts it.
  const delayEnds = (r.haltedSince ?? 0n) + r.exitDelay;
  const refusals: ExitRefusal[] = [];
  if (r.now < delayEnds) refusals.push("ExitTooSoon");
  if (!base) refusals.push("ExitNotOpen");
  if (base && r.now < base.slowLaneOpensAt) refusals.push("DisputeWindowOpen");
  if (base && r.openDisputes > 0) refusals.push("DisputePending");
  if (base && refusals.length === 0) return { state: "open", snapshotId: base.snapshotId };
  const windowEnds = base?.slowLaneOpensAt ?? 0n;
  const opensAt = base && r.openDisputes === 0 ? (delayEnds > windowEnds ? delayEnds : windowEnds) : null;
  return { state: "closed", refusals, opensAt, now: r.now };
};
