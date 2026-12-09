import { TERMS } from "./terms";

export const HISTORY = {
  utcTime: (iso: string) => iso.replace("T", " ").replace(/\.\d{3}Z$/, " UTC"),
  coverageColumn: "Rows shown",
  coverage: {
    open: "Orders still on the book.",
    orders: "Recent orders from the exchange. Some past orders may be left out.",
    trades: "Recent trades from the exchange. Older trades may be missing.",
    deposits: "Funds added since the last time the network saved its state.",
    withdrawals: "Pending sends and sends in the latest list from the exchange.",
  },
  receivedCoin: "Coin received",
  beforeFee: "Before fee",
  tradeFee: "Trade fee",
  afterFee: "After fee",
  dateColumn: "Date (UTC)",
  dateUnknown: "Date not known",
  subtitle: "Your orders, trades and transfers, newest first.",
  connect: `Connect your wallet to see your trades in ${TERMS.history}.`,
  noWaiting: "No orders are waiting.",
  noOrders: "No recent orders to show.",
  noTrades: "No recent trades to show.",
  snapshotEvidence: "Network record",
  snapshotUnchecked: "Network record not checked",
  noRecentAdds: "No recent moves from your wallet to the exchange. The network keeps older records.",
} as const;
