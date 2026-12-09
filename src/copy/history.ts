import { TERMS } from "./terms";

export const HISTORY = {
  utcTime: (iso: string) => iso.replace("T", " ").replace(/\.\d{3}Z$/, " UTC"),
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
