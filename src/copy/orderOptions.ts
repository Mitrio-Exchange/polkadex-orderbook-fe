/**
 * The Advanced form's order options and what an order did (venue api.md section 5.1, UX.md 2.3).
 * An Advanced deck (copy.test.ts): it may use the Advanced word list, and an order still trades
 * or is done, never fills. Post only is an Advanced term (ADVANCED_TERMS.postOnly).
 */
import { ADVANCED_TERMS } from "./advancedTerms";
import { SIMPLE_TRADE } from "./simpleTrade";
import { TERMS, inSentence } from "./terms";

const GTC = "Good until cancelled";

const restingHelp = `Choose ${GTC} to use ${ADVANCED_TERMS.postOnly} or set an expiry.`;

export const ORDER_OPTIONS = {
  skipReview: `Place orders without review when I trade in ${TERMS.advanced}`,
  skipHelp: `${TERMS.advancedView} only. ${TERMS.simple} trades still need a review.`,
  settingFailed: "We could not save this setting. Review is on in this tab.",
  reviewTitle: "Check your order",
  place: "Place order",
  refreshReview: "Review again",
  checkAgain: "Check this order again before you place it.",
  noQuote: "A current price for the whole order is needed.",
  marketRisk: "The price can change. This order has no set price limit.",
  type: "Order type",
  limit: "Limit",
  market: "Market",
  limitValue: "Value at your price",
  estimatedValue: "Current estimated value",
  on: "On",
  available: TERMS.readyToTrade,
  unknown: "Unknown",
  fullAmount: "Full amount",
  fullPrice: "Full price",
  share: "Share of funds",
  maker: "Maker rate",
  taker: "Taker rate",
  makerHelp: "The rate when your order waits before it trades.",
  takerHelp: "The rate when your order trades at once.",
  makerEstimate: "Est. maker fee",
  takerEstimate: "Est. taker fee",
  bookEstimate: "Size and cost use current prices. Both may change.",
  smallShare: "This share is too small for this market. Check the minimum and enter an amount.",
  tif: "Time in force",
  tifs: {
    gtc: GTC,
    ioc: "Trade now, cancel the rest",
    fok: "Trade all now or cancel",
  },
  tifHelp: {
    gtc: "The order waits until it trades or you cancel it. If you set an expiry, it stops waiting then.",
    ioc: `Trades what it can at once. The rest is cancelled. ${restingHelp}`,
    fok: `Trades in full at once, or not at all. ${restingHelp}`,
  },
  postOnly: ADVANCED_TERMS.postOnly,
  postOnlyHelp: "Placed only if it waits in the book. Refused if it would trade at once.",
  expires: "Expires",
  expiries: {
    never: "Never",
    "10m": "In 10 minutes",
    "1h": "In 1 hour",
    "1d": "In 1 day",
    "7d": "In 7 days",
  },
  expiresHelp: "Whatever has not traded leaves the book at that time.",
  /** What an order did, from the write's own reply (lib/trade/orderOptions.ts, orderResult). */
  result: {
    resting: "Order placed",
    restingPart: `${TERMS.partDone}. The rest is ${inSentence(TERMS.waiting)}.`,
    all: `${TERMS.done}. The whole order traded.`,
    part: `${TERMS.partDone}. The rest was cancelled.`,
    none: "Nothing traded, so the order was cancelled.",
    /* Logged, but the reply did not say which order it was: said as the Simple view says it. */
    unknown: SIMPLE_TRADE.unknownResult,
  },
  /** The order service's own checks on the options, before anything is signed. */
  check: {
    amountStep: (lot: string, ticker: string) => `The amount must be a whole multiple of ${lot} ${ticker}.`,
    priceStep: (tick: string, ticker: string) => `The price must be a whole multiple of ${tick} ${ticker}.`,
    expiryPassed: "This expiry time has passed. Choose a later one.",
    postOnlyRests: `Pick ${GTC} to use ${ADVANCED_TERMS.postOnly}.`,
  },
} as const;
