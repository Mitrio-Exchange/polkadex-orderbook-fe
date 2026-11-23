/**
 * The name the user sees for each concept, in one place (docs/UX.md section 6).
 *
 * Changing "Add funds" to "Deposit" changes every label and every sentence
 * that names the term in its base form: sentences read it from this object
 * (mid-sentence through `inSentence`), never retype it. docs/REBRANDING.md.
 * copy.test.ts fails when a copy deck types a multi-word term as a whole
 * string. Not one line for inflected forms: "Collecting..." and "sends" are
 * typed in their decks and a rename must check them by hand.
 */
const SIMPLE = "Simple";
const ADVANCED = "Advanced";

export const TERMS = {
  /** Moving funds from the user's wallet onto the exchange. */
  addFunds: "Add funds",
  /** Moving funds from the exchange back to the user's wallet. */
  sendToWallet: "Send to wallet",
  /** Taking coins that were sent out into the wallet (a claim). docs/UX.md 3.3. */
  collect: "Collect",
  /** The page that lists what you own. */
  funds: "Funds",
  /** The list of what happened. */
  history: "History",
  /** The list of every market. */
  markets: "Markets",
  /** One market's trading screen. */
  trade: "Trade",
  /**
   * Coins in the user's wallet that are not on the exchange yet. Shown while
   * the Funds page still has two panels (until sprint 9, story A7).
   */
  inWallet: "In your wallet",
  /** Coins on the exchange that can be traded now. docs/UX.md 2.1. */
  readyToTrade: "Ready to trade",
  /** Coins held by trades that are still waiting. docs/UX.md 2.1. */
  inWaitingTrades: "In waiting trades",
  /** The protection that stops a buy or sell if the price moves too far. */
  priceGuard: "price guard",
  /** Saying yes in the wallet app. */
  confirmInWallet: "Confirm in wallet",
  /** Linking a wallet app to the exchange. */
  connectWallet: "Connect wallet",
  /** A buy or sell at a price the user picks, which may wait. */
  setMyPrice: "Set my price",
  /** An order that is still waiting. */
  waiting: "Waiting",
  /** An order that is finished. */
  done: "Done",
  /** An order that finished in part. */
  partDone: "Part done",
  /** The trading key held in this browser. */
  thisDevice: "This device",
  /** An Advanced limit order that may only wait in the book, never trade at once (UX.md 2.3). */
  postOnly: "Post only",
  /** The two views of a market, as the toggle names them. */
  simple: SIMPLE,
  advanced: ADVANCED,
  simpleView: `${SIMPLE} view`,
  advancedView: `${ADVANCED} view`,
} as const;

export type Term = keyof typeof TERMS;

/** A term inside a sentence: "Add funds" becomes "add funds". */
export const inSentence = (term: string): string => term.charAt(0).toLowerCase() + term.slice(1);
