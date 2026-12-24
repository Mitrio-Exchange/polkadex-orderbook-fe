import { describe, it, expect } from "vitest";

import * as constants from "./index";
import { NOTIFICATIONS } from "./notifications";
import { WALLET, resolveLegacyRoute } from "@/lib/routes/wallet";
import { isAppPath } from "@/lib/routes/appPaths";
import { HISTORY_TAB, historyTab } from "@/lib/routes/history";
import { TRANSFER_STATUS } from "@/copy/transferStatus";
import { TERMS } from "@/copy/terms";
import { DEVICE_SETUP } from "@/copy/deviceSetup";
import { ORDER_OPTIONS } from "@/copy/orderOptions";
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
    expect(n.description).toMatch(/last 0\.5 PDEX was cancelled/);
    expect(n.message).toBe("Sell at your price: Part done");
    expect(n.description).not.toMatch(/for 3 PDEX/);
  });

  it("a partial fill still resting says the rest is open", () => {
    const n = NOTIFICATIONS.partialFilledOrder(order());
    expect(n.description).toContain("2.5 of 3 PDEX");
    expect(n.description).toMatch(/still waiting/);
  });

  it("a complete fill reads as one", () => {
    const n = NOTIFICATIONS.filledOrder(order({ filledQuantity: "3" }));
    expect(n.description).toContain("3 PDEX traded");
    expect(n.message).toBe("Sell at your price: Done");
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

describe("notices use the journey's words and state only the observed result", () => {
  it.each([
    ["Bid", "LIMIT", "Buy at your price"], ["Ask", "LIMIT", "Sell at your price"],
    ["Bid", "MARKET", "Buy now"], ["Ask", "MARKET", "Sell now"],
  ] as const)("reports the request separately from what traded (%s, %s)", (side, mode, label) => {
    for (const result of ["resting", "restingPart", "all", "part", "none", "unknown"] as const) {
      const n = NOTIFICATIONS.placeOrder(side, mode, "1234.000000000001", "BASE", "USD", result);
      expect(n.message).toBe(`${label}: ${ORDER_OPTIONS.result[result]}`);
      expect(n.description).toBe(`You asked to ${side === "Bid" ? "buy" : "sell"} 1234.000000000001 BASE for USD.`);
      expect(copyProblems(n.message!)).toEqual([]);
      expect(copyProblems(n.description!)).toEqual([]);
    }
  });
  it("describes a cancelled request without calling its original size the amount cancelled", () => {
    const n = NOTIFICATIONS.cancelOrder(order({ side: "Bid", type: "LIMIT" }));
    expect(n.message).toBe("Buy at your price: Cancelled");
    expect(n.description).toBe("2.5 of 3 PDEX traded in PDEX/USDT. The last 0.5 PDEX was cancelled.");
    expect(NOTIFICATIONS.cancelOrder(order({ filledQuantity: "0" })).description)
      .toBe("You asked to sell 3 PDEX for USDT.");
  });
  it.each([
    ["transferToTradingAccount", "PENDING", "adding", "Information"],
    ["transferToTradingAccount", "CONFIRMED", "added", "Success"],
    ["transferToFundingAccount", "CONFIRMED", "notReady", "Information"],
    ["transferToFundingAccount", "READY: fast lane", "ready", "Information"],
    ["transferToFundingAccount", "CLAIMED", "collected", "Information"],
    ["transferToFundingAccount", "DISPUTED: private detail", "held", "Information"],
    ["transferToFundingAccount", "RETURNED: private detail", "expired", "Information"],
    ["transferToFundingAccount", "EXPIRED: claims closed", "expired", "Information"],
    ["transferToFundingAccount", "RETURNED: credited back to your trading balance", "expired", "Information"],
    ["transferToTradingAccount", "FAILED", "failed", "Error"],
    ["transferToFundingAccount", "FAILED: private detail", "failed", "Error"],
    ["transferToFundingAccount", "FUTURE: private detail", "unknown", "Information"],
  ] as const)("matches History for %s with status %s", (factory, status, kind, tone) => {
    const tx = { amount: "1.000000000001", asset: { ticker: "PDEX" }, status } as never;
    const n = NOTIFICATIONS[factory](tx);
    const action = factory === "transferToTradingAccount" ? TERMS.addFunds : TERMS.sendToWallet;
    expect(n.message).toBe(`${action}: 1.000000000001 PDEX`);
    expect(n.description).toBe(TRANSFER_STATUS[kind]);
    if (kind === "failed") expect(n.description).toMatch(/check your balance in Funds/i);
    else expect(n.description).not.toMatch(/check your balance in Funds/i);
    expect(n.type).toBe(tone);
  });
  it("omits a missing amount and keeps the known coin", () => {
    const n = NOTIFICATIONS.transferToFundingAccount({ amount: NaN, asset: { ticker: "USD" } } as never);
    expect(n.message).toBe(`${TERMS.sendToWallet}: USD`);
    expect(n.description).toBe(TRANSFER_STATUS.unknown);
  });
  it("names device setup and offers adding funds as an optional next step", () => {
    const n = NOTIFICATIONS.newTradingAccount();
    expect(n.message).toBe(DEVICE_SETUP.done);
    expect(n.description).toBe("If you need coins to trade, choose Add funds.");
    expect(copyProblems(n.description!)).toEqual([]);
  });
});

it("keeps the constants free of messages that no form reads", () => {
  for (const gone of ["ErrorMessages", "CrossChainError", "CUSTOM_ADDRES_NAME"]) expect(constants).not.toHaveProperty(gone);
});
