import { TRANSFER_PROGRESS } from "@/copy/transferProgress";
import { balanceText } from "./exactCapacity";
import { fundingShortfall } from "./fundingDraft";
import { ADD_FUNDS } from "@/copy/addFunds";
import { MOVE_FUNDS } from "@/copy/moveFunds";
import { amountText } from "@/lib/trade/display";
import { amountValue, canonicalAmountText, isAmountLike } from "@/lib/amount/amountFormat";

/**
 * Moving funds between the funding account and the trading balance.
 *
 * WHAT THIS IS, AND WHY THE APP HAS BEEN CALLING IT SOMETHING ELSE
 * The settlement pallet's `deposit` moves assets from the funding account, on
 * chain, into the trading balance on the venue. That is the internal transfer -
 * not a deposit in the sense any exchange user means, which is "put money in
 * from outside". `useWithdraw` is the same move reversed, not an exit from the
 * chain.
 *
 * MM shipped those two as screens called Deposit and Withdraw, and a third
 * screen called Transfer whose copy said transfers were no longer needed. So
 * every label was wrong, and the one that was RIGHT told users the step did not
 * exist. On a self-custodial exchange "Withdraw" meaning "moved it two inches
 * sideways" is the failure that makes someone think their money left and did
 * not arrive.
 *
 * The user sees neither name: to-trading is Add funds and to-funding is Send to
 * wallet (TERMS, docs/UX.md 6.1). The words come from `copy/moveFunds.ts`.
 *
 * Pure decision logic.
 */

export type Direction = "to-trading" | "to-funding";

export const OTHER_DIRECTION: Record<Direction, Direction> = {
  "to-trading": "to-funding",
  "to-funding": "to-trading",
};

/**
 * Parse `?direction=`, defaulting to the move a user is far more likely to want.
 *
 * To-trading is the default because it is the step between having funds and
 * being able to trade, and it is the one a new user is sent here for. Defaulting
 * to the other direction would put an exit path in front of someone trying to
 * get started.
 */
export const parseDirection = (raw: string | null | undefined): Direction =>
  raw === "to-funding" ? "to-funding" : "to-trading";

export type DirectionCopy = {
  /**
   * The submit button. The same for both directions, because both open the
   * wallet; the direction switch and the page title say which way it goes.
   */
  action: string;
  from: string;
  to: string;
  /** "You have N ..." for the balance this move spends. */
  have: (amount: string) => string;
  /** What the user should understand has happened afterwards. */
  result: string;
};

export const directionCopy = (d: Direction): DirectionCopy =>
  d === "to-trading"
    ? {
        action: MOVE_FUNDS.confirm,
        from: MOVE_FUNDS.inWallet,
        to: MOVE_FUNDS.ready,
        have: MOVE_FUNDS.haveInWallet,
        result: TRANSFER_PROGRESS.finalized,
      }
    : {
        action: MOVE_FUNDS.confirm,
        from: MOVE_FUNDS.ready,
        to: MOVE_FUNDS.inWallet,
        have: MOVE_FUNDS.haveReady,
        // Receiving the request does not establish arrival in the wallet.
        result: TRANSFER_PROGRESS.requested,
      };

/** Which balance limits this move. */
export const sourceBalance = (
  d: Direction,
  balances: { funding: string | null; trading: string | null }
): string | null => (d === "to-trading" ? balances.funding : balances.trading);

export type TransferReadiness =
  /**
   * `amount` is a legacy display approximation. `text` is what gets compared and SENT: a
   * withdrawal's amount is converted from the typed decimal to the asset's
   * smallest units exactly, which a float's binary noise would not allow.
   */
  | { ok: true; amount: number; text: string }
  | { ok: false; reason: string };

/**
 * Everything that must be true before this can be submitted.
 *
 * Checked BEFORE the button rather than after the signature - the funds
 * proposal lists "zero fee balance mid-flow" as an edge case that must be
 * designed rather than discovered, and the same applies to every other
 * precondition here.
 */
export const transferReadiness = ({
  direction,
  raw,
  balances,
  assetSelected,
  hasTradingAccount,
}: {
  direction: Direction;
  raw: string;
  balances: { funding: string | null; trading: string | null };
  assetSelected: boolean;
  hasTradingAccount: boolean;
}): TransferReadiness => {
  if (!assetSelected) return { ok: false, reason: MOVE_FUNDS.chooseCoin };

  // A move to trading needs somewhere to move it to. Naming this before the
  // amount is typed saves someone filling in a form that cannot submit.
  if (!hasTradingAccount) {
    return { ok: false, reason: ADD_FUNDS.needsDevice };
  }

  if (!isAmountLike(raw)) {
    // Left to the amount field's own message; nothing useful to add here, and
    // two complaints about one input is noise.
    return { ok: false, reason: "" };
  }
  if (balanceText(raw) === null) return { ok: false, reason: ADD_FUNDS.precise };

  const amount = amountValue(raw);
  if (amount <= 0) return { ok: false, reason: "" };

  const available = sourceBalance(direction, balances);

  // Unknown is not zero. If we could not read the balance we do not know that
  // this is too much, and blocking on a failed read would strand a user whose
  // funds are fine.
  if (fundingShortfall(raw, available) !== null) {
    return {
      ok: false,
      reason: directionCopy(direction).have(amountText(available, 38, "down")),
    };
  }

  return { ok: true, amount, text: canonicalAmountText(raw) as string };
};
