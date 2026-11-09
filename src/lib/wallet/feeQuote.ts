import { balanceText } from "./exactCapacity";
/**
 * Turn `useTransactionFee`'s result into a fee that can be trusted, or null.
 *
 * WHY THIS IS A MODULE AND NOT A `?? 0.02` AT THE CALL SITE
 * `useTransactionFee` returns a fixed shape whose IDLE, LOADING and FAILED
 * states all carry `fee: 0`:
 *
 *     const intiialData = { fee: 0, hash: "", extrinsicName: "", palletName: "" };
 *     return { ...(data ?? intiialData), success: isSuccess, loading: ... };
 *
 * So `fee` alone cannot distinguish "the network charges nothing" from "we have
 * not asked yet" from "the query threw". Reading it directly is the same class
 * of bug as a ticker rendering an unknown price as `0`, except this one decides
 * how much money a user is told they can move.
 *
 * THE DIRECTION OF THE ERROR IS THE POINT. A fee of 0 reserves nothing, so the
 * maximum becomes the entire balance; the user presses Max, and the extrinsic
 * fails on chain with nothing left to pay with. Understating capacity is a
 * nuisance. Overstating it is a dead end the user cannot diagnose.
 *
 * This is also why the old `FEE_ESTIMATE_PDEX = 0.02` is not kept as a fallback.
 * A constant that happens to be conservative today stops being conservative the
 * moment the chain's fees move, and nothing would report that it had - which is
 * exactly what `docs/BACKLOG.md` E17-S13 flagged as the failure to watch.
 * Null propagates; a wrong number does not.
 *
 * Pure fee interpretation.
 */

export type FeeQuoteResult = {
  /** Meaningless unless `success` is true - see above. */
  fee: number;
  feeText?: string | null;
  success: boolean;
  loading: boolean;
};

/**
 * The quoted fee in PDEX, or null when there is no answer yet.
 *
 * Null covers: not asked, in flight, failed, and any non-finite number the
 * chain or a mock might produce. A negative fee is also rejected: it cannot be
 * real, and it would ADD to the maximum rather than subtract from it.
 */
export const quotedFee = (r: FeeQuoteResult | null | undefined): number | null => {
  if (!r) return null;
  if (r.loading) return null;
  if (!r.success) return null;
  if (typeof r.fee !== "number") return null;
  if (!Number.isFinite(r.fee)) return null;
  if (r.fee < 0) return null;
  return r.fee;
};

/**
 * What to tell someone while the fee is unknown.
 *
 * Returned as a distinct state rather than an empty string so the caller cannot
 * accidentally render "" and leave the user looking at a disabled Max button
 * with no explanation - which is the "app reports something it does not know"
 * pattern wearing a different hat.
 */
export type FeeStatus = "quoted" | "pending" | "unavailable";

export const feeStatus = (r: FeeQuoteResult | null | undefined): FeeStatus => {
  if (!r) return "unavailable";
  if (r.loading) return "pending";
  return quotedFee(r) === null ? "unavailable" : "quoted";
};

/**
 * The network fee that applies to a transfer, by direction.
 *
 * THE TWO DIRECTIONS ARE NOT SYMMETRIC, AND THE FORM TREATED THEM AS IF THEY
 * WERE. Both were charged a flat 0.02.
 *
 *   to-trading (funding -> trading) is the settlement pallet's `deposit`, a real
 *   extrinsic that is signed and submitted to the chain. It costs a transaction
 *   fee. That is the one worth quoting.
 *
 *   to-funding (trading -> funding) is NOT a transaction. `useWithdraw` signs a
 *   request and posts it to the venue's gateway - there is no `api.tx` and no
 *   `signAndSend` anywhere in that path. Reserving a chain fee against it took
 *   capacity away from the user for a cost nobody charges.
 *
 * ONE THING THIS DOES NOT MODEL, DELIBERATELY. The withdrawn funds are released
 * by the pallet's `claim_withdrawal` once their snapshot is accepted, which IS
 * an extrinsic and does cost a fee. So a user who empties their trading balance
 * still needs the native token in the funding account later. That is a real
 * constraint and it belongs to the ready-to-claim screen (backlog E5-S6), not to
 * this form: charging it here would name the wrong step, which is the mistake
 * learnings 5.11 is entirely about.
 */
export const transferFee = (
  direction: "to-trading" | "to-funding",
  quote: FeeQuoteResult | null | undefined,
): number | null => (direction === "to-funding" ? 0 : quotedFee(quote));

/** Exact fee for transfer limits. Never recover it from an approximate number. */
export const quotedFeeText = (quote: FeeQuoteResult | null | undefined): string | null =>
  quote?.success && !quote.loading ? balanceText(quote.feeText) : null;
