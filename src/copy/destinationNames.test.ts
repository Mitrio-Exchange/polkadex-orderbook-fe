import { describe, expect, it, vi } from "vitest";
import { COLLECT } from "./collect";
import { HELP_TOPICS } from "./help";
import { HISTORY } from "./history";
import { TRADING_RISKS } from "./legal";
import { PRICED_ORDER } from "./pricedOrder";
import { SHELL } from "./shell";
import { TERMINAL } from "./terminal";
import { TRANSFER_PROGRESS } from "./transferProgress";
import { WAITING_TRADES } from "./waitingTrades";
import { ORDER_RECOVERY } from "./orderRecovery";
import { SEND_TO_WALLET } from "./sendToWallet";
import { SIMPLE_TRADE } from "./simpleTrade";
import { TERMS } from "./terms";

vi.mock("./terms", async importOriginal => {
  const original = await importOriginal<typeof import("./terms")>();
  return { ...original, TERMS: { ...original.TERMS, funds: "Balances", history: "Activity log", sendToWallet: "Return to wallet" } };
});

describe("the destination named in Help and recovery instructions", () => {
  it.each([
    ["held coins in Help", HELP_TOPICS.funds.action, TERMS.funds],
    ["waiting trade guidance", HELP_TOPICS.waits.body, TERMS.history],
    ["waiting trade action", HELP_TOPICS.waits.action, TERMS.history],
    ["wallet send guidance", HELP_TOPICS.send.body, TERMS.history],
    ["uncertain Simple trade", SIMPLE_TRADE.unknownResult, TERMS.history],
    ["Simple result action", SIMPLE_TRADE.viewHistory, TERMS.history],
    ["saved trade action", ORDER_RECOVERY.history, TERMS.history],
    ["resting order report", ORDER_RECOVERY.reports.resting, TERMS.history],
    ["filled order report", ORDER_RECOVERY.reports.filled, TERMS.history],
    ["closed order report", ORDER_RECOVERY.reports.closed, TERMS.history],
    ["refused order report", ORDER_RECOVERY.reports.rejected, TERMS.funds],
    ["checked collection", COLLECT.afterReview, TERMS.history],
    ["uncertain collection", COLLECT.uncertain, TERMS.history],
    ["confirmed collection call", COLLECT.checkedCall, TERMS.history],
    ["partial collection", COLLECT.partial, TERMS.history],
    ["uncertain send", SEND_TO_WALLET.pending, TERMS.history],
    ["accepted send awaiting collection", SEND_TO_WALLET.received, TERMS.history],
    ["unsaved send reply", SEND_TO_WALLET.writeAfter, TERMS.history],
    ["return to saved send", SEND_TO_WALLET.savedHere, TERMS.sendToWallet],
    ["refused send", SEND_TO_WALLET.refused, TERMS.funds],
    ["refused transfer", TRANSFER_PROGRESS.refused, TERMS.funds],
    ["uncertain transfer", TRANSFER_PROGRESS.unknown, TERMS.history],
    ["transfer list", TRANSFER_PROGRESS.activity, TERMS.history],
    ["transfer balance", TRANSFER_PROGRESS.funds, TERMS.funds],
    ["network change", SHELL.runtimeReview, TERMS.history],
    ["lost reply risk", TRADING_RISKS.sections[0].body[1], TERMS.history],
    ["section navigation", HISTORY.sections, TERMS.history],
    ["list navigation", HISTORY.lists, TERMS.history],
    ["order list", HISTORY.orderList, TERMS.history],
    ["trade list", HISTORY.tradeList, TERMS.history],
    ["export list heading", HISTORY.historyList, TERMS.history],
    ["Advanced orders", TERMINAL.orderHistory, HISTORY.orderList],
    ["Advanced trades", TERMINAL.tradeHistory, HISTORY.tradeList],
    ["waiting trade file", WAITING_TRADES.pastNoIndex, HISTORY.orderList],
    ["waiting trade action", WAITING_TRADES.history, HISTORY.orderList],
    ["priced order action", PRICED_ORDER.orders, HISTORY.orderList],
  ])("%s names the destination as it appears in navigation", (_case, message, destination) => {
    expect(message).toContain(destination);
  });

  it("gives a refused send a concrete check without inviting a second uncertain send", () => {
    for (const message of [SEND_TO_WALLET.refused, TRANSFER_PROGRESS.refused]) {
      expect(message).toMatch(/check.*amount.*balance/i);
    }
    expect(TRANSFER_PROGRESS.unknown).toContain("before");
    for (const message of [SEND_TO_WALLET.pending, TRANSFER_PROGRESS.unknown]) {
      expect(message).toMatch(/no clear reply|could not confirm/);
      expect(message).toContain(TERMS.history);
      expect(message).not.toMatch(/said no|refused/);
    }
  });

  it.each([
    ["unsaved reply", SEND_TO_WALLET.writeAfter],
    ["changed record", SEND_TO_WALLET.changed],
    ["pending reply", SEND_TO_WALLET.pending],
  ])("warns against sending again after a %s", (_, message) => {
    expect(message).toMatch(/do not send.*again/i);
    expect(message).toContain(TERMS.history);
    expect(message).not.toMatch(/try again|not sent|said no/i);
  });

  it("keeps the trading service report distinct from the History destination", () => {
    for (const report of [ORDER_RECOVERY.missing, ORDER_RECOVERY.found]) {
      expect(report).toMatch(/trading service/i);
      expect(report).toMatch(/recent trades/i);
      expect(report).not.toContain(TERMS.history);
    }
  });
});
