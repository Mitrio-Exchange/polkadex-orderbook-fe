/**
 * Fill notices when the amounts did not arrive (review of sprint 1).
 *
 * `fillAmounts` read a missing quantity as 0, so a fill with no amount was
 * announced as "Filled 0 PDEX". Unknown is said in words instead.
 */
export const FILL_REPORT = {
  amountUnknown: (coin: string) => `Some ${coin} traded. We could not read how much.`,
  tradedTitle: (type: string, side: string) => `${type} ${side} order traded`,
} as const;
