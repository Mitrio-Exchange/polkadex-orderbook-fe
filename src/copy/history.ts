import { TERMS } from "./terms";

export const HISTORY = {
  subtitle: "Your orders, trades and transfers, newest first.",
  connect: `Connect your wallet to see your trades in ${TERMS.history}.`,
  noWaiting: "No orders are waiting.",
  noOrders: "No past orders to show.",
  noTrades: "No trades yet",
  noRecentAdds: "No recent moves from your wallet to the exchange. The network keeps older records.",
} as const;
