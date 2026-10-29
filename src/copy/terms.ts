/**
 * The name the user sees for each concept, in one place (docs/UX.md section 6).
 *
 * Changing "Add funds" to "Deposit" everywhere is one line here. Sentences that
 * use a term read it from this object, never retype it. docs/REBRANDING.md.
 */
export const TERMS = {
  /** Moving funds from the user's wallet onto the exchange. */
  addFunds: "Add funds",
  /** Moving funds from the exchange back to the user's wallet. */
  sendToWallet: "Send to wallet",
  /** The page that lists what you own. */
  funds: "Funds",
  /** The list of what happened. */
  history: "History",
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
  /** The two views of a market. */
  simpleView: "Simple view",
  advancedView: "Advanced view",
} as const;

export type Term = keyof typeof TERMS;
