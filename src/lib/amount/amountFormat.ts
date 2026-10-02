/**
 * Is this string a plain decimal amount a user could have meant to type?
 *
 * THE BUG THIS FIXES (reported 2026-08-10)
 * Suresh had 0.148 ETH, tried to bridge `.12`, and got "Must be a number".
 * `.12` is a number. Every amount field in the app used this regex:
 *
 *     /^\d+(\.\d+)?$/
 *
 * `\d+` requires at least one digit BEFORE the decimal point, so a leading-dot
 * amount is rejected. That is one of the two most common ways people type a
 * fraction, and it is the natural one when the value is smaller than one - which
 * on a testnet, where balances are fractions of an ETH, is most of the time.
 *
 * The same regex was copy-pasted into SEVEN places: bridge, deposit, withdraw,
 * limit-order price, limit-order amount, limit-order total, market-order amount.
 * All seven had the bug. Hence one predicate, imported by all of them, so the
 * next correction lands everywhere at once.
 *
 * WHY THE ERROR WAS ESPECIALLY BAD HERE
 * "Must be a number" tells the user their input is the wrong KIND of thing. It
 * is not - it is the right kind, in a shape we declined to parse. So the message
 * sends them looking for a mistake that is not there. Suresh reported it twice,
 * eleven minutes apart, because there was nothing about `.12` to fix.
 *
 * Import-free so it is testable without yup, a form, or a renderer.
 *
 * PORTED TO MM 2026-08-14, per handover sections 2.1 to 2.3.
 *
 * MM NEVER HAD THE `.12` BUG, because it never used that regex - its amount
 * fields are bare `parseFloat`, which accepts a leading dot happily. MM skipped
 * straight to the OTHER half of the defect, 2.3:
 *
 *     const amt = parseFloat(amount) || 0;
 *
 * at five sites. `parseFloat("abc")` is NaN, `NaN || 0` is 0, so unparseable
 * input becomes a valid-looking zero. It then fails a minimum check and the user
 * is told "Minimum amount: X" about something that was never a number - sent to
 * fix a magnitude when the problem was the characters.
 *
 * Worse on the trade form specifically: `amt` also drives the estimated cost, so
 * junk input silently reads as a zero-value order rather than as no order.
 *
 * The handover flags that OFE exported and tested `amountValue()` without wiring
 * it into its yup schemas, so unparseable input there STILL reports a minimum
 * error. MM wires it at the same time as importing it - see the call sites.
 */

/**
 * Accepts:
 *   "12"      whole
 *   "12.5"    the usual form
 *   "0.12"    leading zero
 *   ".12"     NO leading zero - the bug
 *   "12."     trailing dot, which is what a half-typed "12.5" looks like
 *
 * Rejects:
 *   ""  "."  ".."  "1.2.3"     not parseable
 *   "-1"  "+1"                 an amount to send is never signed
 *   "1e5"                      Number() would accept it, but nobody types
 *                              scientific notation into an amount box, and it
 *                              makes "Minimum: 0.001" incomprehensible
 *   "1,000"  " 12"  "12 "      separators and whitespace
 *   "１２"             full-width digits
 *
 * CORRECTION vs the OFE original, verified 2026-08-14. That file says full-width
 * digits are "which Number() DOES accept (Number('１２') === 12)". They are not:
 * `Number("１２")` is NaN, and so is `parseFloat("１２")`. The rejection is still
 * right, but the stated reason was wrong, and a wrong reason is worse than none
 * here - someone reading it would believe this check is what stops a silent
 * reinterpretation, when in fact nothing reinterprets them and the real risk is
 * an unhandled NaN. Reported back for the OFE copy.
 *   "Infinity"  "NaN"
 */
const AMOUNT = /^(?:\d+(?:\.\d*)?|\.\d+)$/;

export const isAmountLike = (value: unknown): boolean => {
  if (typeof value !== "string") return false;
  if (!AMOUNT.test(value)) return false;
  // Belt and braces: the regex already excludes everything non-finite, so this
  // can only fail if the regex is later loosened. Cheap insurance on a money
  // path.
  return Number.isFinite(Number(value));
};

/**
 * The numeric value, or NaN if the string is not an amount.
 *
 * Callers previously did `Number(value || 0)`, which turns unparseable input
 * into 0 and then compares 0 against the minimum - producing "Minimum amount:
 * X" for input that was never a number at all. Returning NaN keeps "not a
 * number" and "too small" as different answers.
 */
export const amountValue = (value: unknown): number =>
  isAmountLike(value) ? Number(value) : Number.NaN;

/**
 * The amount as a canonical decimal STRING, or null if it is not an amount.
 *
 * For payloads whose amount field is a string on the server (the withdraw
 * payload's `amount: String`, which the backend re-serialises and verifies the
 * signature over). Two properties matter and Number() breaks both:
 *
 *   - no float round trip: Number("0.00000001").toString() is "1e-8", which a
 *     decimal parser rejects, and long inputs lose digits
 *   - one spelling per value the user meant: ".5" -> "0.5", "1." -> "1",
 *     "007" -> "7". The input regex accepts all of those; a server-side decimal
 *     parser need not. Trailing fractional zeros are kept, because "1.50" is
 *     what was typed and every decimal parser accepts it.
 *
 * Text in, text out. Never goes through a Number.
 */
export const canonicalAmountText = (value: unknown): string | null => {
  if (!isAmountLike(value)) return null;
  const [rawInt, rawFrac = ""] = (value as string).split(".");
  const int = rawInt.replace(/^0+(?=\d)/, "") || "0";
  return rawFrac.length > 0 ? `${int}.${rawFrac}` : int;
};
