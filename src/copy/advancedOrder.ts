/**
 * What the Advanced form says when the core refuses an order it logged (venue api.md section 5.1),
 * by the core's RejectReason (lib/trade/orderFailure.ts). Only the reasons whose Simple words would
 * not be true here are listed; every other refusal is said as the Simple view says it. The venue's
 * own sentence (src/venue/errors.ts) stays in the error for details and is never shown.
 */
import { TERMS, inSentence } from "./terms";

export const ADVANCED_ORDER = {
  refused: {
    /* The Simple view checks the balance before it sends, so there this means funds still updating. */
    InsufficientFunds: `Not enough coins are ${inSentence(TERMS.readyToTrade)} for this order.`,
  },
} as const;
