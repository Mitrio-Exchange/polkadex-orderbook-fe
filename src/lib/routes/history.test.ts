import { describe, expect, it } from "vitest";

import { HISTORY_TAB, HISTORY_TABS, historyLink, historyTab } from "./history";
import { WALLET } from "./wallet";

describe("History tab links", () => {
  it("link to the Activity route with the tab named", () => {
    expect(historyLink(HISTORY_TAB.orders)).toBe(`${WALLET.activity}?tab=${HISTORY_TAB.orders}`);
    expect(historyLink(HISTORY_TAB.orders, { check: true })).toBe(`${WALLET.activity}?tab=${HISTORY_TAB.orders}&check=trade`);
    expect(historyLink(HISTORY_TAB.open, { check: false })).toBe(`${WALLET.activity}?tab=${HISTORY_TAB.open}`);
  });

  it("read back to the tab they name, for every tab", () => {
    for (const tab of HISTORY_TABS) {
      const raw = new URLSearchParams(historyLink(tab).split("?")[1]).get("tab");
      expect(historyTab(raw)).toBe(tab);
    }
  });

  it("fall back to open orders for a key the page does not have", () => {
    // The keys the old notifications used. They opened the first tab silently.
    expect(historyTab("orderHistory")).toBe(HISTORY_TAB.open);
    expect(historyTab(null)).toBe(HISTORY_TAB.open);
    // Positive twin: a real key is not swallowed by the fallback.
    expect(historyTab(HISTORY_TAB.withdrawals)).toBe(HISTORY_TAB.withdrawals);
  });
});
