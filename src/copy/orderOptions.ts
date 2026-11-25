/**
 * The Advanced form's order options and what an order did (venue api.md section 5.1, UX.md 2.3).
 * An Advanced deck (copy.test.ts): it may use the Advanced word list, and an order still trades
 * or is done, never fills. Maker only is an Advanced term (ADVANCED_TERMS.makerOnly).
 */
import { ADVANCED_TERMS } from "./advancedTerms";
import { SIMPLE_TRADE } from "./simpleTrade";
import { TERMS, inSentence } from "./terms";

const GTC = "Good until cancelled";

export const ORDER_OPTIONS = {
  tif: "Time in force",
  tifs: {
    gtc: GTC,
    ioc: "Trade now, cancel the rest",
    fok: "Trade all now or cancel",
  },
  tifHelp: {
    gtc: "Waits in the book until it trades or you cancel it.",
    ioc: "Trades what it can at once. The rest is cancelled.",
    fok: "Trades in full at once, or not at all.",
  },
  makerOnly: ADVANCED_TERMS.makerOnly,
  makerOnlyHelp: "Placed only if it waits in the book. Refused if it would trade at once.",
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
    expiryPassed: "This expiry time has passed. Choose a later one.",
    makerOnlyRests: `Pick ${GTC} to use ${ADVANCED_TERMS.makerOnly}.`,
  },
} as const;
