import { AMOUNT_INPUT as T } from "@/copy/amountInput";
import { amountValue, isAmountLike } from "./amountFormat";

/**
 * What, precisely, is wrong with what the user typed.
 *
 * WHY THIS EXISTS SEPARATELY FROM `amountFormat`
 * `amountFormat.ts` is a verbatim port from OFE and is kept byte-identical so
 * the two can be diffed when either changes. This is MM's half: the handover
 * records that OFE exported and tested `amountValue()` and then never wired it
 * into its schemas, so unparseable input there STILL reports a minimum-amount
 * error. Importing a validator changes nothing until something asks it a
 * question.
 *
 * THE DISTINCTION THAT MATTERS
 * "Not a number" and "too small" are different answers and the user needs to
 * know which one they got. Collapsing them - which `parseFloat(x) || 0` does by
 * turning junk into a valid-looking zero - sends someone to fix the magnitude of
 * a value whose problem was its characters.
 *
 * EMPTY IS NOT AN ERROR
 * A field the user has not filled in yet is not a mistake, and flashing a
 * complaint at someone mid-keystroke reads as though the field is broken. The
 * submit button stays disabled; that is what says "not yet".
 */

export type AmountLimits = {
  /** Smallest the exchange will accept. */
  min?: number | null;
  /** What the user actually holds, if known. */
  balance?: number | null;
  /** For the message, e.g. "USDT". */
  ticker?: string;
};

/**
 * `null` means "nothing to say" - either it is fine, or it is too early to
 * complain.
 */
function entryProblem(
  raw: string,
  copy: typeof T.amount | typeof T.price,
  { min, balance, ticker }: AmountLimits = {},
): string | null {
  const trimmedIsEmpty = raw.trim() === "";
  // Not yet filled in. Not a mistake.
  if (trimmedIsEmpty) return null;

  // A lone "." or a trailing "12." is what a half-typed number looks like.
  // `isAmountLike` accepts "12." deliberately; "." alone it does not, but
  // complaining about it while someone is still typing is noise.
  if (raw.trim() === ".") return null;

  if (!isAmountLike(raw)) {
    // Names the shape rather than saying "invalid", so the user can see what to
    // change. Deliberately not "Must be a number": for `.12` that was true of
    // the input and false as a diagnosis, and it cost a tester two reports
    // eleven minutes apart.
    return copy.format;
  }

  const value = amountValue(raw);
  if (value === 0) return copy.zero;

  if (typeof min === "number" && Number.isFinite(min) && value < min) {
    return T.minimum(String(min), ticker);
  }

  if (typeof balance === "number" && Number.isFinite(balance) && value > balance) {
    // States the number they have, because "insufficient balance" makes the
    // user go and look it up on another screen.
    return balance > 0 ? T.balance(String(balance), ticker) : T.empty(String(balance), ticker);
  }

  return null;
}

export const describePriceProblem = (raw: string) => entryProblem(raw, T.price);

export const describeAmountProblem = (raw: string, limits?: AmountLimits) => entryProblem(raw, T.amount, limits);

/**
 * Can this be submitted?
 *
 * Deliberately NOT `!describeAmountProblem(...)`: an empty field has no problem
 * to describe and is still not submittable. Two different questions, and
 * deriving one from the other is how an empty form gets a live submit button.
 */
export const canSubmitAmount = (
  raw: string,
  limits: AmountLimits = {}
): boolean =>
  isAmountLike(raw) &&
  amountValue(raw) > 0 &&
  describeAmountProblem(raw, limits) === null;

/**
 * The value to compute with, or 0 when there is nothing usable.
 *
 * The zero here is honest because it is only ever reached for input that has
 * already been rejected for display purposes - it exists so an estimated-total
 * line renders `0` rather than `NaN` while the user types. Never use it for a
 * submitted amount; use `amountValue` and check it.
 */
export const amountForDisplay = (raw: string): number => {
  const value = amountValue(raw);
  return Number.isFinite(value) ? value : 0;
};
