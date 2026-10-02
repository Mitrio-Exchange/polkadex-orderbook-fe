/**
 * 24h change from a ticker's open and close, or nulls when it cannot be known.
 *
 * Replaces the same arithmetic duplicated in useTickers and the subscription
 * provider, which had two defects:
 *
 *   - open = 0 (a market with no trade at the start of the window) gave
 *     (close - 0) / 0 = Infinity, and `isNaN(Infinity)` is false, so the
 *     Markets list could show "+Infinity%"
 *   - every other unknowable case (missing or junk open/close) was turned into
 *     0 - "unknown rendered as a value" (learnings 1.4), a flat 0.00% for a
 *     market nobody has priced
 *
 * Null flows through to the display layer, which already renders an absent
 * figure as a hyphen. Import-free.
 */
export type DayChange = {
  priceChange24Hr: number | null;
  priceChangePercent24Hr: number | null;
};

const round = (value: number, places: number): number => {
  const p = 10 ** Math.max(0, Math.min(12, Math.floor(places)));
  return Math.round(value * p) / p;
};

export const dayChange = (
  open: unknown,
  close: unknown,
  pricePrecision: number
): DayChange => {
  const o = Number(open);
  const c = Number(close);
  if (open === null || open === undefined || close === null || close === undefined) {
    return { priceChange24Hr: null, priceChangePercent24Hr: null };
  }
  if (!Number.isFinite(o) || !Number.isFinite(c) || o <= 0) {
    return { priceChange24Hr: null, priceChangePercent24Hr: null };
  }
  const change = c - o;
  return {
    priceChange24Hr: round(change, Number.isFinite(pricePrecision) ? pricePrecision : 8),
    // Two places: the display shows two, and rounding a percentage to the
    // PRICE precision (as before) turned 2.7% into 3% on whole-unit markets.
    priceChangePercent24Hr: round((change / o) * 100, 2),
  };
};
