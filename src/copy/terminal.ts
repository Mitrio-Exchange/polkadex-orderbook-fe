import { TERMS, inSentence } from "./terms";
import { CANCEL_RECOVERY } from "./cancelRecovery";
import { HISTORY } from "./history";

function quoted(price: string, ticker?: string | null) {
  const unit = ticker?.trim();
  return unit ? `${price} ${unit}` : price;
}

function tradeUnit(ticker?: string | null) {
  const symbol = ticker?.trim();
  return symbol ? `(${symbol})` : "";
}

const cancelUnknown = `The cancel could not be confirmed. Check your ${inSentence(TERMS.waiting)} orders before trying again.`;
const checkSaved = `Check ${CANCEL_RECOVERY.title} in the ${TERMS.simpleView}.`;
export const TERMINAL = {
  noPrice: "No price to use",
  moreBids: { above: "Scroll bids up", below: "Scroll bids down", both: "Scroll bids both ways" },
  moreAsks: { above: "Scroll asks up", below: "Scroll asks down", both: "Scroll asks both ways" },
  belowPrice: (bound: string, ticker?: string | null) => `Below ${quoted(bound, ticker)}`,
  bidsBelow: (bound: string, ticker?: string | null) => `Bids below ${quoted(bound, ticker)}`,
  useBid: (price: string, ticker?: string | null) => `Use bid price ${quoted(price, ticker)}`,
  useAsk: (price: string, ticker?: string | null) => `Use ask price ${quoted(price, ticker)}`,
  switchedToLimit: (form: string, price: string, ticker?: string | null) =>
    `${form} switched to Limit at ${quoted(price, ticker)}. No order was placed.`,
  buyForm: "Buy order",
  sellForm: "Sell order",
  grouping: "Group prices by tick",
  size: "Size",
  recentTrades: "Recent trades",
  tradeUnit,
  tradeColumn: (label: string, ticker?: string | null) => {
    const unit = tradeUnit(ticker);
    return unit ? `${label} ${unit}` : label;
  },
  tradesLoading: "Reading recent trades...",
  tradesEmpty: "No recent trades for this pair.",
  tradesFailed: "We could not read recent trades. Try again.",
  tradesStale: "These trades are from the last check. We could not get fresh data.",
  tradesPaused: "Check your connection. We will read trades when you are back online.",
  tradesPausedCached: "These trades are from the last check. Check your connection.",
  checkTrades: "Check trades",
  checkingTrades: "Checking trades...",
  deepLoading: "Reading more prices now.",
  deepError: "Could not read more prices.",
  deepHint: "Choose 1x to see prices without grouping.",
  deepEmpty: "There are no orders in this book.",
  orderHistory: HISTORY.orderList,
  tradeHistory: HISTORY.tradeList,
  coverage: "Only the most recent orders and trades are shown.",
  pair: "Pair",
  action: "Action",
  waitingTrades: "Waiting trades",
  cancel: "Cancel",
  orderNumber: (id: string) => `Order ${id}`,
  cancelOnePurpose: "cancel this order",
  cancellingOne: "Cancelling order...",
  cancelledOne: (id: string) => `Order cancelled: ${id}`,
  noNumber: "This order has no number yet. Check the list again.",
  noMarket: "We could not find this order's market. Check the list again.",
  alreadyDone: (status: string) => `Already ${status}.`,
  cancelUnknown,
  cancelBusy: `The exchange is busy. Wait a moment, then check your ${inSentence(TERMS.waiting)} orders before trying again.`,
  cancelOwner: "Another wallet owns this order. Check which wallet you chose.",
  cancelMissing: `We could not find this order. Check ${TERMS.history} to see if it traded.`,
  checkSaved,
  cancelUnresolved: `${cancelUnknown} ${checkSaved}`,
  cancelReadFailed: `${CANCEL_RECOVERY.readFailed} ${cancelUnknown} ${checkSaved}`,
  savedFull: `${CANCEL_RECOVERY.full} Open the ${TERMS.simpleView}.`,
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
