import { describe, expect, it, vi } from "vitest";
import { COLLECT } from "./collect";
import { HELP_TOPICS } from "./help";
import { ORDER_RECOVERY } from "./orderRecovery";
import { SEND_TO_WALLET } from "./sendToWallet";
import { SIMPLE_TRADE } from "./simpleTrade";
import { TERMS } from "./terms";

vi.mock("./terms", async importOriginal => {
  const original = await importOriginal<typeof import("./terms")>();
  return { ...original, TERMS: { ...original.TERMS, funds: "Balances", history: "Activity log" } };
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
    ["checked collection", COLLECT.afterReview, TERMS.history],
    ["uncertain collection", COLLECT.uncertain, TERMS.history],
    ["confirmed collection call", COLLECT.checkedCall, TERMS.history],
    ["partial collection", COLLECT.partial, TERMS.history],
    ["uncertain send", SEND_TO_WALLET.pending, TERMS.history],
    ["unsaved send reply", SEND_TO_WALLET.writeAfter, TERMS.history],
  ])("%s names the destination as it appears in navigation", (_case, message, destination) => {
    expect(message).toContain(destination);
  });

  it("keeps the node's recent history distinct from the user's destination", () => {
    for (const report of [ORDER_RECOVERY.missing, ORDER_RECOVERY.found]) {
      expect(report).toMatch(/node.*history/);
      expect(report).not.toContain(TERMS.history);
    }
  });
});
