import { COLLECT } from "@/copy/collect";

/**
 * Withdrawals that are waiting to be claimed, and what to say about them.
 *
 * WHY THIS EXISTS: THE MONEY STOPS HALFWAY
 * Moving trading -> funding is TWO steps, and the app only ever did the first.
 *
 *   1. `useWithdraw` signs a payload and posts it to the matching engine. No
 *      extrinsic, no chain fee. The engine queues the withdrawal into a
 *      snapshot.
 *   2. Once that snapshot is processed the withdrawal turns `READY`, and the
 *      funds are released only when the user submits `ocex.claimWithdraw(sid)`.
 *      That IS an extrinsic and it does cost a fee.
 *
 * Step 2 had no user interface at all. `WithdrawsProvider` was never mounted,
 * nothing called the claim path, and the toast after step 1 said the funds
 * "will be credited in a few minutes" - which is not true and cannot become
 * true on its own. The money is not lost; it sits claimable and the app gives
 * no way to claim it. That is worse than an error, because nothing looks wrong.
 *
 * WHY GROUPED BY SNAPSHOT AND NOT BY ASSET
 * A snapshot is what the chain accepts, so it is the unit a withdrawal becomes
 * claimable in. On the venue each withdrawal in it is paid by its own claim,
 * one transaction each (venue api.md §7), so one button claims the snapshot's
 * withdrawals in turn, and the hint below says how many signatures that is.
 *
 * Import-free.
 */

/** One asset inside a claimable snapshot. Mirrors core's WithdrawGroupItem. */
export type ClaimItem = {
  asset: { ticker?: string; symbol?: string; id?: string; decimal?: number } | null;
  index?: number;
  amountText?: string;
  amount: string;
  status: string;
};

/** A snapshot, which is the thing `claimWithdraw` actually acts on. */
export type ClaimGroup = {
  sid: number;
  items: ClaimItem[];
};

export type ClaimState =
  /** Nothing is waiting. */
  | { kind: "none" }
  /** At least one snapshot can be claimed right now. */
  | { kind: "claimable"; groups: ClaimGroup[]; assetCount: number }
  /**
   * Withdrawals exist but none are READY yet. NOT the same as "none": the user
   * has money in flight and needs to know it is coming rather than gone.
   */
  | { kind: "settling"; pending: number; held: number };

/**
 * A withdrawal is claimable only at `READY`.
 *
 * Compared case-insensitively and trimmed because this value arrives from the
 * engine as a string and has already varied in shape once across backends - the
 * Lambda and Rust engines disagreed about response envelopes (see
 * userActionResponse.ts). A status that arrives as "ready" must not silently
 * mean "not claimable", because the failure is invisible: the user simply never
 * sees a Claim button.
 */
/**
 * The state a status names: its first word. A venue withdrawal's status says
 * why after a colon - "READY: fast lane, paid at once", "WAITING: slow lane
 * opens at block 1240" - and the word before it is what decides the panel.
 */
const stateOf = (status: unknown): string | null =>
  typeof status === "string" ? status.trim().split(/[\s:]/)[0].toUpperCase() : null;

export const isClaimable = (status: unknown): boolean => stateOf(status) === "READY";

/**
 * Still on its way. Anything not READY and not done or lost is money in flight:
 * waiting for its snapshot, for the slow lane, or for a dispute to end.
 */
const SETTLING = ["PENDING", "INQUEUE", "CONFIRMED", "WAITING", "DISPUTED"];

export const isSettling = (status: unknown): boolean => SETTLING.includes(stateOf(status) ?? "");

/**
 * Held by a dispute: settling, never claimable. Venue ruling 82 holds the slow
 * lane while a dispute on an earlier snapshot could revoke this one, and the
 * venue service then writes "DISPUTED: ..." (venue/funds.ts laneStatus). The
 * collect panel says so in words (COLLECT.held) rather than only "not ready".
 */
export const isHeld = (status: unknown): boolean => stateOf(status) === "DISPUTED";

/**
 * What the wallet should say about withdrawals right now.
 *
 * Takes the raw withdrawal list rather than core's pre-grouped output so the
 * settling case is visible: `groupWithdrawsBySnapShotIds` filters to READY
 * first, so anything still in flight has already been discarded by the time
 * that function returns. Reading only its output is exactly how "you have
 * nothing" gets shown to someone whose money is mid-transfer.
 */
export const claimState = (
  withdrawals: ReadonlyArray<{ snapshot_id?: unknown; status?: unknown }> | null | undefined
): ClaimState => {
  if (!withdrawals || withdrawals.length === 0) return { kind: "none" };

  const ready = withdrawals.filter((w) => isClaimable(w?.status));
  const settling = withdrawals.filter((w) => isSettling(w?.status)).length;
  const held = withdrawals.filter((w) => isHeld(w?.status)).length;

  if (ready.length === 0) {
    return settling > 0 ? { kind: "settling", pending: settling, held } : { kind: "none" };
  }

  // Group by snapshot, preserving first-seen order so the list does not
  // reshuffle under the user between polls.
  const order: number[] = [];
  const bySid = new Map<number, ClaimItem[]>();
  for (const w of ready) {
    const sid = w?.snapshot_id;
    if (typeof sid !== "number" || !Number.isSafeInteger(sid) || sid < 0) continue;
    if (!bySid.has(sid)) {
      bySid.set(sid, []);
      order.push(sid);
    }
    bySid.get(sid)!.push(w as unknown as ClaimItem);
  }

  const groups = order.map((sid) => ({ sid, items: bySid.get(sid)! }));
  const assetCount = groups.reduce((n, g) => n + g.items.length, 0);
  if (groups.length === 0) return { kind: "none" };
  return { kind: "claimable", groups, assetCount };
};

/**
 * What to show beside a claimable snapshot.
 *
 * Names the fee, because claiming is an extrinsic and someone who has just
 * emptied their trading balance may not be holding the native token needed to
 * pay for it. Better to say so next to the button than to let the signature
 * fail. An unknown fee coin is said in words rather than printed as "".
 */
export const claimHint = (assetCount: number, nativeSymbol: string): string => {
  const coin = nativeSymbol.trim();
  if (assetCount === 1) return coin ? COLLECT.feeOne(coin) : COLLECT.feeOneCoinUnknown;
  const count = String(assetCount);
  return coin ? COLLECT.feeMany(count, coin) : COLLECT.feeManyCoinUnknown(count);
};
