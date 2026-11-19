import { describe, expect, it } from "vitest";

import { notificationHref } from "./notificationHref";
import { HISTORY_TAB, historyLink } from "./history";
import { WALLET } from "./wallet";

/*
 * Review of sprint 1: notifications are stored, so browsers kept the dead
 * hrefs after the producers were fixed. These are the values they hold.
 */
describe("a stored notification link", () => {
  it("maps the old per-asset transfer page to the transfer form", () => {
    expect(notificationHref("/transfer/PDEX")).toBe(WALLET.transfer);
  });

  it("maps the old History tab names to the tabs that exist", () => {
    expect(notificationHref("/history?tab=openOrders")).toBe(historyLink(HISTORY_TAB.open));
    expect(notificationHref("/history?tab=orderHistory")).toBe(historyLink(HISTORY_TAB.orders));
  });

  it("maps other old paths through the legacy redirects", () => {
    expect(notificationHref("/balances")).toBe(WALLET.root);
    expect(notificationHref("/history")).toBe(WALLET.activity);
  });

  it("drops a tab the page does not have, keeping the page", () => {
    expect(notificationHref(`${WALLET.activity}?tab=nonsense`)).toBe(WALLET.activity);
  });

  it("keeps a current link as it is", () => {
    // Positive twin: the mapping does not rewrite links that are already right.
    const current = historyLink(HISTORY_TAB.deposits);
    expect(notificationHref(current)).toBe(current);
    expect(notificationHref("/trading/PDEXUSDT")).toBe("/trading/PDEXUSDT");
    expect(notificationHref(`${WALLET.transfer}?direction=to-trading`)).toBe(`${WALLET.transfer}?direction=to-trading`);
  });

  it("gives no link for a path that names no page", () => {
    expect(notificationHref("/rewards")).toBeUndefined();
    expect(notificationHref("/nowhere")).toBeUndefined();
    expect(notificationHref("https://example.invalid/x")).toBeUndefined();
    expect(notificationHref("")).toBeUndefined();
    expect(notificationHref(undefined)).toBeUndefined();
    expect(notificationHref(42)).toBeUndefined();
  });
});
