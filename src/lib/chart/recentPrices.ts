export const RECENT_PRICES_LIMIT = 500;
export const RECENT_PRICES_REFRESH_MS = 30_000;
export const RECENT_PRICES_MAX_AGE_MS = 60_000;
export type RecentPrice = { at: number; price: string; units: string };
export type RecentPrices = { seq: number; checkedAt: number; points: RecentPrice[] };

// X is trade order, explicitly labelled in the UI, not elapsed time. Several
// fills can share a log entry and timestamp. Never collapse them into one point.
// Only bounded SVG coordinates become floats; subtract integer prices first so
// adjacent u128 prices cannot collapse at JavaScript's precision limit.
export function recentPricePlot(points: RecentPrice[]): { x: number; y: number }[] {
  if (!points.length) return [];
  const prices = points.map((point) => BigInt(point.units));
  const low = prices.reduce((a, b) => a < b ? a : b);
  const high = prices.reduce((a, b) => a > b ? a : b);
  return prices.map((price, i) => ({
    x: points.length === 1 ? 150 : 4 + i * 292 / (points.length - 1),
    y: high === low ? 50 : 96 - Number((price - low) * 92_000_000n / (high - low)) / 1_000_000,
  }));
}
