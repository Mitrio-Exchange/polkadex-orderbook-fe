import { WALLET } from "./wallet";

/**
 * The History (Activity) page's tabs, keyed once.
 *
 * WHY A MODULE
 * Order notifications linked to `?tab=openOrders` and `?tab=orderHistory`
 * while the page's own keys were `open` and `orders`. An unknown key falls back
 * to the first tab, so every link "worked" and half of them opened the wrong
 * list (review 2026-11-18, 3.1 C3). Two spellings of one key drift; one export
 * cannot.
 *
 * Import-free apart from the route table, so links are testable without a router.
 */
export const HISTORY_TAB = {
  open: "open",
  orders: "orders",
  trades: "trades",
  deposits: "deposits",
  withdrawals: "withdrawals",
} as const;

export type HistoryTab = (typeof HISTORY_TAB)[keyof typeof HISTORY_TAB];

export const HISTORY_TABS: readonly HistoryTab[] = Object.values(HISTORY_TAB);

/** The tab a `?tab=` value names, or the first tab when it names none. */
export const historyTab = (raw: string | null | undefined): HistoryTab =>
  HISTORY_TABS.find((t) => t === raw) ?? HISTORY_TAB.open;

/**
 * A link to one History tab. `check` adds the "check your trade" notice the
 * Simple view uses after an uncertain order.
 */
export const historyLink = (tab: HistoryTab, opts: { check?: boolean } = {}): string => {
  const params = new URLSearchParams({ tab });
  if (opts.check) params.set("check", "trade");
  return `${WALLET.activity}?${params.toString()}`;
};
