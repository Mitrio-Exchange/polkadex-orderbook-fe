import { isAppPath } from "./appPaths";
import { HISTORY_TAB, historyTab, type HistoryTab } from "./history";
import { WALLET, resolveLegacyRoute } from "./wallet";

/**
 * A stored notification's link, made current on read.
 *
 * Notifications persist in localStorage, so fixing the producers
 * (review 2026-11-18, 3.1 C2, C3) left every existing browser holding the old
 * hrefs: `/transfer/PDEX` (no such route) and `/history?tab=openOrders` (no
 * such tab). The panel links whatever is stored, so the old values are mapped
 * here, and anything that still names no page becomes no link at all. A link
 * that lands somewhere else is worse than none (learnings 5.2).
 *
 * Import-free apart from the route modules.
 */

/** History tab keys the old notifications used. */
const OLD_TABS: Record<string, HistoryTab> = {
  openOrders: HISTORY_TAB.open,
  orderHistory: HISTORY_TAB.orders,
  tradeHistory: HISTORY_TAB.trades,
};

export const notificationHref = (href: unknown): string | undefined => {
  if (typeof href !== "string" || !href.trim()) return undefined;
  const raw = href.trim();
  // `/transfer/<ticker>` was the old per-asset transfer page.
  const legacy = /^\/transfer\/[^/?]+/.test(raw) ? WALLET.transfer + raw.replace(/^\/transfer\/[^/?]+/, "") : raw;
  const resolved = resolveLegacyRoute(legacy) ?? legacy;
  const [pathname, query = ""] = resolved.split("?");
  if (!isAppPath(pathname)) return undefined;
  if (pathname !== WALLET.activity) return resolved;

  // An Activity link keeps its tab only if the page has it (or had it under an old name).
  const params = new URLSearchParams(query);
  const tab = params.get("tab");
  if (tab !== null) {
    const mapped = OLD_TABS[tab] ?? (historyTab(tab) === tab ? (tab as HistoryTab) : null);
    if (mapped) params.set("tab", mapped);
    else params.delete("tab");
  }
  const rest = params.toString();
  return rest ? `${pathname}?${rest}` : pathname;
};
