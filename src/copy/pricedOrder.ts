import { HISTORY } from "./history";
import { PRICE_DRAFT } from "./priceDraft";
import { TERMS, inSentence } from "./terms";

export const PRICED_ORDER = {
  intro: "Choose your amount and price. You can place this trade here after a review.",
  review: "Review trade",
  confirm: "Place trade",
  sending: "Placing your trade...",
  edit: "Edit trade",
  reviewTitle: "Check your trade",
  resultTitle: "Your trade result",
  quantity: "Coins to trade, before fees",
  price: "Your price per coin",
  held: "Funds for the part that waits stay held until it trades or you cancel.",
  priceNote: "This is not a stop price. It may trade right away.",
  noSend: "Review trade does not place it. You choose Place trade on the next screen.",
  advanced: `${PRICE_DRAFT.apply} only opens a draft. Changes there can change your trade.`,
  replace: `${PRICE_DRAFT.apply} will replace your old draft for this market.`,
  connect: TERMS.connectWallet,
  funds: "We could not check your funds. Check them before you place this trade.",
  checkFunds: "Check funds",
  checkPurpose: "check your funds",
  short: (amount: string, coin: string) => `You can use up to ${amount} ${coin}. Edit your amount or ${inSentence(TERMS.addFunds)}.`,
  addFunds: TERMS.addFunds,
  changed: "The market's rules changed. Edit this trade and check it once more.",
  purpose: "place this trade",
  placed: "Your trade was placed.",
  waitingBuy: (amount: string, coin: string) => `${amount} ${coin} were left to buy at your price or less.`,
  waitingSell: (amount: string, coin: string) => `${amount} ${coin} were left to sell at your price or more.`,
  snapshot: "This is the reply when you placed it. Check your trades for changes.",
  heldResult: "Funds for the waiting part stay held. You can ask to cancel from your trades.",
  orders: `View ${HISTORY.orderList}`,
} as const;
