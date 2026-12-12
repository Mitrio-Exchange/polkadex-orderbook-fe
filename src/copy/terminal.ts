import { TERMS, inSentence } from "./terms";
import { HISTORY } from "./history";

function quoted(price: string, ticker?: string | null) {
  const unit = ticker?.trim();
  return unit ? `${price} ${unit}` : price;
}

export const TERMINAL = {
  noPrice: "No price to use",
  useBid: (price: string, ticker?: string | null) => `Use bid price ${quoted(price, ticker)}`,
  useAsk: (price: string, ticker?: string | null) => `Use ask price ${quoted(price, ticker)}`,
  switchedToLimit: (form: string, price: string, ticker?: string | null) =>
    `${form} switched to Limit at ${quoted(price, ticker)}. No order was placed.`,
  buyForm: "Buy order",
  sellForm: "Sell order",
  grouping: "Group prices by tick",
  deepLoading: "Reading more prices now.",
  deepError: "Could not read more prices.",
  orderHistory: HISTORY.orderList,
  tradeHistory: HISTORY.tradeList,
  coverage: "Only the most recent orders and trades are shown.",
  waitingTrades: "Waiting trades",
  marketCancel: (market: string) => `Cancel all on ${market}`,
  marketCount: (count: number, market: string) =>
    `We found ${count} ${inSentence(TERMS.waiting)} ${count === 1 ? "order" : "orders"} on ${market}.`,
  marketScope: `This stops all orders still ${inSentence(TERMS.waiting)} on this market when your request arrives.`,
  marketPurpose: (market: string) => `cancel all orders on ${market}`,
  bulk: (count: number) => `Cancel all on all markets (${count})`,
  waiting: (count: number) => count === 1 ? "Across all markets, 1 order still waits." : `Across all markets, ${count} orders still wait.`,
  scope: "This stops all orders still waiting when your request gets there.",
  cancelled: (count: number) => `Orders cancelled: ${count}.`,
  bulkScopeRefused: "Your request was refused. Check which markets this device can trade on.",
  bulkRefused: "Your request was refused. Check your waiting orders.",
  unchecked: "Check your waiting orders. The cancelled count is unknown.",
  cancelling: "Cancelling orders...",
  chooseMarket: "Choose a market to cancel its orders.",
  keep: "Keep them",
  cancelPurpose: "stop trades on all markets",
  active: "Keys act on this side.",
  shortcuts: "Outside form controls, B selects Buy and S selects Sell. Esc clears the draft.",
  reviewShortcut: "Enter opens a review so you can check the price and amount.",
  sendShortcut: "Enter sends the order without review once the checks pass.",
  priceShortcut: "Use the up and down arrows to move through prices. On a book price, Enter sets the price.",
} as const;
