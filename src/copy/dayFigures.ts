/**
 * The 24-hour figures on the trading bar and the markets list (issue #52).
 *
 * The venue's ticker carries the bid, the ask and the last fill, and no 24-hour
 * change or volume (api.md section 12). A hyphen in every one of those cells
 * reads as a broken screen, so while no market has them, one sentence says so.
 * When the gateway serves them, the figures come back on their own.
 */
export const DAY_FIGURES = {
  notYet: "No price change or volume for the last day yet.",
} as const;
