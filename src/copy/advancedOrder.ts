/**
 * What the Advanced form says when the core refuses an order it logged (venue api.md section 5.1),
 * by the core's RejectReason (lib/trade/orderFailure.ts). Only the reasons the Advanced form needs
 * its own words for are listed, where the Simple words would not be true here or would say too
 * little; every other refusal is said as the Simple view says it. The venue's own sentence
 * (src/venue/errors.ts) stays in the error for details and is never shown.
 */
import { TERMS, inSentence } from "./terms";

export const ADVANCED_ORDER = {
  refused: {
    /* The Simple view checks the balance before it sends, so there this means funds still updating. */
    InsufficientFunds: `Not enough coins are ${inSentence(TERMS.readyToTrade)} for this order. Reduce the amount.`,
    /* The options' refusals (api.md section 5.1): the venue's sentences name post-only and fill-or-kill. */
    PostOnlyWouldCross: "This would have traded at once, so it was not placed. Change the limit price.",
    FillOrKillUnfillable: "It could not all trade at once, so nothing traded. Try a smaller amount.",
    AlreadyExpired: "The order was not placed because it expired. Choose a later expiry time.",
  },
} as const;
