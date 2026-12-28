// A withdrawal and a deposit as the app lists them, from the venue's withdrawals stream and the
// chain's records (api.md §7, §11; the pallet's `verify_claim`). Import-free apart from types.
import type { WithdrawalLeafView } from "@/venue/wire";

import type { Asset, Transaction, TransactionStatus } from "../types";
import type { ClaimRecord, LoggedDeposit } from "./chain";
import { blockWaitMs } from "@/lib/chain/blockWait";
import { unitsText } from "./units";

// Neither carries a time or a fee: unknown, never a made-up 0, since an unknown is never rendered
// as a value.
const UNKNOWN_TIME = new Date(Number.NaN);
const UNKNOWN = Number.NaN;

// The leading word decides what the claim panel offers (lib/wallet/claims); the rest says why,
// in the record's own terms. In the order the pallet checks a claim.
export const laneStatus = (amount: bigint, r: ClaimRecord): TransactionStatus => {
  if (r.claimed) return "CLAIMED";
  if (r.status === "revoked") return "REVOKED: governance's recovery snapshot holds it";
  if (r.status === null) return "PENDING: the chain's record of its snapshot is not read yet";
  if (r.status === "disputed" && !r.publicDispute) return "DISPUTED: no lane pays while a signer's dispute stands";
  if (r.claimsClosed) return "EXPIRED: claims closed";
  if (amount <= r.fastLaneRoom) return "READY: fast lane, paid at once";
  if (r.status === "disputed") return "DISPUTED: the fast lane has no room and the slow lane waits for the dispute";
  if (r.slowLaneOpensAt !== null && r.now >= r.slowLaneOpensAt) {
    // Venue ruling 82: a dispute that could still revoke this snapshot holds the slow lane.
    return r.disputePending ? "DISPUTED: the slow lane waits for a dispute on an earlier snapshot" : "READY: slow lane";
  }
  return r.slowLaneOpensAt === null
    ? "WAITING: for the slow lane"
    : `WAITING: slow lane opens at block ${r.slowLaneOpensAt} (now ${r.now})`;
};

function transferAmount(units: string | bigint, asset: Asset): Pick<Transaction, "amountText" | "amount"> {
  const amountText = unitsText(units, asset.decimal);
  return { amountText, amount: Number(amountText) };
}

const waitOf = (amount: bigint, r: ClaimRecord, blockTimeMs: number | null): Pick<Transaction, "opensInMs"> => {
  const ms = isWaiting(laneStatus(amount, r)) ? blockWaitMs(r.slowLaneOpensAt, r.now, blockTimeMs) : null;
  return ms === null ? {} : { opensInMs: ms };
};

/** Waiting for a block, not for a dispute to end or a record to be read. */
export const isWaiting = (status: TransactionStatus): boolean => status.startsWith("WAITING");

// An accepted leaf: claimable, waiting or done, as `laneStatus` says.
export const toWithdrawal = (leaf: WithdrawalLeafView, asset: Asset, record: ClaimRecord, blockTimeMs: number | null = null): Transaction => ({
  txType: "WITHDRAW",
  ...transferAmount(leaf.amount, asset),
  ...waitOf(BigInt(leaf.amount), record, blockTimeMs),
  fee: UNKNOWN,
  timestamp: UNKNOWN_TIME,
  status: laneStatus(BigInt(leaf.amount), record),
  asset,
  isReverted: false,
  stid: leaf.index,
  snapshot_id: leaf.snapshot_id,
  index: leaf.index,
});

// A request the core holds until a snapshot with it is accepted (api.md §7 item 2).
export const toPendingWithdrawal = (amount: string, asset: Asset): Transaction => ({
  txType: "WITHDRAW",
  ...transferAmount(amount, asset),
  fee: UNKNOWN,
  timestamp: UNKNOWN_TIME,
  status: "PENDING: waiting for the next snapshot",
  asset,
  isReverted: false,
  stid: -1,
});

// api.md §11: the venue credits a deposit once its ingress entry is applied.
export const toDeposit = (d: LoggedDeposit, asset: Asset, appliedIngress: bigint): Transaction => ({
  txType: "DEPOSIT",
  ...transferAmount(d.amount, asset),
  fee: UNKNOWN,
  timestamp: UNKNOWN_TIME,
  status: d.ingressNonce <= appliedIngress ? "CONFIRMED" : "PENDING: the venue has not applied it yet",
  asset,
  isReverted: false,
  stid: Number(d.ingressNonce),
  ingressNonce: d.ingressNonce.toString(),
  logReadBlock: d.logReadBlock,
});
