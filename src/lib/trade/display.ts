/**
 * An exact amount as the Simple view shows it: grouped thousands, at most
 * `places` decimals, trailing zeros dropped, rounded the way the sentence needs.
 *
 *   down     for "You can spend up to" and "You get about": never overstate
 *   up       for "Never more than" and "The smallest buy is": never understate
 *   nearest  for estimates either way
 *
 * Text in, text out, through bignumber.js: a float never touches an amount the
 * user may act on (docs/ENGINEERING-RULES.md rule 2). A nonzero amount that
 * rounds to zero shows as "<0.000001" rather than "0", which would be false.
 */
import BigNumber from "bignumber.js";

const BN = BigNumber.clone({ EXPONENTIAL_AT: [-40, 40] });

const MODES = { down: BigNumber.ROUND_DOWN, up: BigNumber.ROUND_UP, nearest: BigNumber.ROUND_HALF_UP } as const;

export const amountText = (value: string | null | undefined, places: number, round: keyof typeof MODES = "nearest"): string => {
  if (value === null || value === undefined) return "";
  const n = new BN(value);
  if (!n.isFinite()) return "";
  const p = Math.max(0, Math.min(places, 18));
  const r = n.decimalPlaces(p, MODES[round]);
  if (r.isZero() && !n.isZero()) return `<${new BN(1).shiftedBy(-p).toFixed()}`;
  return r.toFormat({ groupSize: 3, groupSeparator: ",", decimalSeparator: "." }).replace(/\.?0+$/, (m) => (m.includes(".") || r.decimalPlaces() ? "" : m));
};
