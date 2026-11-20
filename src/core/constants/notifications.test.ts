import { describe, it, expect } from "vitest";

import { NOTIFICATIONS } from "./notifications";
import { WALLET, resolveLegacyRoute } from "@/lib/routes/wallet";
import { isAppPath } from "@/lib/routes/appPaths";
import { HISTORY_TAB, historyTab } from "@/lib/routes/history";
import { copyProblems } from "@/copy/check";

/*
 * The case that was reported against OFE, and that MFE had too: a Sell of 3
 * PDEX that filled 2.5, the remaining 0.5 cancelled by the engine for being
 * under the minimum. The notice said "Filled ... for 3 PDEX".
 */
const order = (over: Record<string, unknown> = {}) =>
  ({
    side: "Ask",
    type: "LIMIT",
    quantity: "3",
    filledQuantity: "2.5",
    market: { baseAsset: { ticker: "PDEX" }, quoteAsset: { ticker: "USDT" } },
    ...over,
  }) as never;

describe("fill notices report what traded", () => {
  it("a closed order with a cancelled remainder says so", () => {
    const n = NOTIFICATIONS.filledOrder(order());
    expect(n.description).toContain("2.5 of 3 PDEX");
    expect(n.description).toMatch(/remaining 0\.5 PDEX was cancelled/);
    expect(n.message).toMatch(/Partially Filled/);
    expect(n.description).not.toMatch(/for 3 PDEX/);
  });

  it("a partial fill still resting says the rest is open", () => {
    const n = NOTIFICATIONS.partialFilledOrder(order());
    expect(n.description).toContain("2.5 of 3 PDEX");
    expect(n.description).toMatch(/still open/);
  });

  it("a complete fill reads as one", () => {
    const n = NOTIFICATIONS.filledOrder(order({ filledQuantity: "3" }));
    expect(n.description).toContain("Filled 3 PDEX");
    expect(n.message).toMatch(/Order Filled/);
  });
});

/*
 * Review 2026-11-18, 3.1 C2 and C3. `/transfer/PDEX` matched no route and fell
 * through to /markets; `?tab=openOrders` named no History tab and opened the
 * first one. Every href is checked against the route table the app registers.
 */
const order_ = order();
const tx = { amount: "1", asset: { ticker: "PDEX" } } as never;
const ALL = {
  placeOrder: NOTIFICATIONS.placeOrder("Bid", "LIMIT", "1", "PDEX", "USDT"),
  cancelOrder: NOTIFICATIONS.cancelOrder(order_),
  partialFilledOrder: NOTIFICATIONS.partialFilledOrder(order_),
  filledOrder: NOTIFICATIONS.filledOrder(order_),
  transferToTradingAccount: NOTIFICATIONS.transferToTradingAccount(tx),
  transferToFundingAccount: NOTIFICATIONS.transferToFundingAccount(tx),
  newTradingAccount: NOTIFICATIONS.newTradingAccount(),
};

describe("every notification links somewhere real", () => {
  it("covers every notification", () => {
    expect(Object.keys(ALL).sort()).toEqual(Object.keys(NOTIFICATIONS).sort());
  });

  it.each(Object.entries(ALL))("%s links to a registered route", (_name, n) => {
    const href = n.href ?? "";
    const [path] = href.split("?");
    expect(isAppPath(path)).toBe(true);
    // Not through a redirect: a link that lands by redirect hides that its target moved.
    expect(resolveLegacyRoute(href)).toBeNull();
  });

  it("the probe finds a dead link when there is one", () => {
    // Rule 12: prove the check can fail. The old href is not a route.
    expect(isAppPath("/transfer/PDEX")).toBe(false);
  });

  const tabOf = (href?: string) => new URLSearchParams(href?.split("?")[1]).get("tab");
  it("opens the History tab each notice is about", () => {
    expect(tabOf(ALL.placeOrder.href)).toBe(HISTORY_TAB.open);
    expect(tabOf(ALL.partialFilledOrder.href)).toBe(HISTORY_TAB.open);
    expect(tabOf(ALL.cancelOrder.href)).toBe(HISTORY_TAB.orders);
    expect(tabOf(ALL.filledOrder.href)).toBe(HISTORY_TAB.orders);
    expect(tabOf(ALL.transferToTradingAccount.href)).toBe(HISTORY_TAB.deposits);
    expect(tabOf(ALL.transferToFundingAccount.href)).toBe(HISTORY_TAB.withdrawals);
  });

  it("names a real tab in every History link", () => {
    // A History link with no tab opens Open Orders, whatever it was about.
    const history = Object.values(ALL).filter((n) => n.href?.split("?")[0] === WALLET.activity);
    expect(history.length).toBeGreaterThan(0);
    for (const n of history) {
      const tab = tabOf(n.href);
      expect(tab).not.toBeNull();
      expect(historyTab(tab)).toBe(tab);
    }
  });

  it("promises nothing the copy checks ban", () => {
    for (const n of Object.values(ALL)) {
      expect(copyProblems(n.description ?? "").filter((p) => p.startsWith("promise"))).toEqual([]);
    }
    // Positive twin: the same check does catch the sentence that was removed.
    expect(copyProblems("Don't worry your funds are safe.")).toContain('promise "safe"');
  });
});
