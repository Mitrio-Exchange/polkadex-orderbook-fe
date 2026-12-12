/**
 * The 24-hour figures on the trading bar and the markets list (issue #52).
 *
 * The venue's ticker carries the bid, the ask and the last fill, and no 24-hour
 * change or volume (api.md section 12). A hyphen in every one of those cells
 * reads as a broken screen, so while no market has them, one sentence says so.
 * It says "we cannot show", not "no change": a flat price and no trades would be
 * figures, and these are unknown.
 * When the gateway serves them, the figures come back on their own.
 */
export const DAY_FIGURES = {
  last: "Last",
  change: "24h",
  volume: "Volume",
  volume24h: "24h Volume",
  notYet: "We cannot show the last day's price change or volume yet.",
} as const;
