import { TERMS } from "./terms";

export const HISTORY = {
  subtitle: "Your orders, trades and transfers, newest first.",
  connect: `Connect your wallet to see your trades in ${TERMS.history}.`,
  noWaiting: "No orders are waiting.",
  noOrders: "No past orders in the recent history.",
  noTrades: "No trades in the recent history.",
  snapshotEvidence: "Snapshot evidence",
  snapshotUnchecked: "Signed snapshot unchecked",
  noRecentAdds: "No recent moves from your wallet to the exchange. The network keeps older records.",
} as const;
