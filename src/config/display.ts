/**
 * How amounts are shown, where it is a product choice rather than a fact.
 *
 * Cash-like coins are shown like money, two decimals, because that is how a
 * person reads a price in dollars. Everything else shows up to six. A coin's
 * own decimals are a protocol fact (from the chain); this is presentation, set
 * here so it changes in one place.
 */
export const CASH_LIKE = ["USDT", "USDC", "DAI", "USD", "PUSD"] as const;

/** Decimal places to show for an amount of this coin. */
export const displayPlaces = (ticker: string | undefined, decimals: number | undefined): number => {
  const own = decimals ?? 6;
  if (ticker && (CASH_LIKE as readonly string[]).includes(ticker.toUpperCase())) return Math.min(own, 2);
  return Math.min(own, 6);
};
