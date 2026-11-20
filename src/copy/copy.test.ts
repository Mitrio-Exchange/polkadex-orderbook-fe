import { describe, expect, it } from "vitest";

import { allStrings, copyProblems, syllables } from "./check";
import { SIMPLE_TRADE } from "./simpleTrade";
import { TERMS } from "./terms";
import { DEVICE_SETUP } from "./deviceSetup";
import { ORDER_RECOVERY } from "./orderRecovery";
import { HOSTING } from "./hosting";
import { DEVICE_ACCESS } from "./deviceAccess";
import { DEVICE_REMOVAL } from "./deviceRemoval";
import { ORDER_READINESS } from "./orderReadiness";
import { TRADE_VIEW } from "./tradeView";
import { RESULT_BALANCES } from "./resultBalances";
import { TRANSFER_PROGRESS } from "./transferProgress";
import { ADD_FUNDS } from "./addFunds";
import { DEPOSIT_RECOVERY } from "./depositRecovery";
import { RECOVERY_PRIVACY } from "./recoveryPrivacy";
import { WALLET_REMAINDER } from "./walletRemainder";
import { LOCAL_DEPOSIT_LIMIT } from "./localDepositLimit";
import { PRICE_DRAFT } from "./priceDraft";
import { PRICED_ORDER } from "./pricedOrder";
import { DEVICE_TRADE } from "./deviceTrade";
import { RECENT_PRICES } from "./recentPrices";
import { WAITING_TRADES } from "./waitingTrades";
import { BUY_COINS } from "./buyCoins";
import { STOP_TRADE } from "./stopTrade";
import { CANCEL_RECOVERY } from "./cancelRecovery";
import { MARKET_SWITCH } from "./marketSwitch";
import { ORDER_STATUS } from "./orderStatus";
import { CONNECT_WALLET } from "./connectWallet";
import { FILL_REPORT } from "./fillReport";

describe("the Simple view's words pass the copy checks (PRODUCT.md P9, P10)", () => {
  // Sprint 1 (review 2026-11-18, story A1).
  it.each(allStrings({ MARKET_SWITCH, ORDER_STATUS, CONNECT_WALLET, FILL_REPORT }).map((s) => [s]))("journey fixes: %s", (text) => {
    expect(copyProblems(text)).toEqual([]);
  });
  it.each(allStrings(CANCEL_RECOVERY).map(s => [s]))("saved stop: %s", text => {
    expect(copyProblems(text)).toEqual([]);
  });
  it.each(allStrings(STOP_TRADE).map(s => [s]))("stop trade: %s", text => {
    expect(copyProblems(text)).toEqual([]);
  });
  it.each(allStrings(BUY_COINS).map(s => [s]))("buy entry: %s", text => {
    expect(copyProblems(text)).toEqual([]);
  });
  it.each(allStrings(WAITING_TRADES).map(s => [s]))("waiting trades: %s", text => {
    expect(copyProblems(text)).toEqual([]);
  });
  it.each(allStrings(RECENT_PRICES).map(s => [s]))("recent prices: %s", text => {
    expect(copyProblems(text)).toEqual([]);
  });
  it.each(allStrings({ PRICE_DRAFT, PRICED_ORDER, DEVICE_TRADE }).map(s => [s]))("price draft, order and device: %s", text => {
    expect(copyProblems(text)).toEqual([]);
  });
  it.each(allStrings(LOCAL_DEPOSIT_LIMIT).map(s => [s]))("local coin limit: %s", text => {
    expect(copyProblems(text)).toEqual([]);
  });
  it.each(allStrings(WALLET_REMAINDER).map(s => [s]))("wallet remainder: %s", text => {
    expect(copyProblems(text)).toEqual([]);
  });
  it.each(allStrings(RECOVERY_PRIVACY).map(s => [s]))("recovery privacy: %s", text => {
    expect(copyProblems(text)).toEqual([]);
  });
  it.each(allStrings(DEPOSIT_RECOVERY).map(s => [s]))("deposit recovery: %s", text => {
    expect(copyProblems(text)).toEqual([]);
  });
  it.each(allStrings(TRANSFER_PROGRESS).map(s => [s]))("transfer progress: %s", text => {
    expect(copyProblems(text)).toEqual([]);
  });
  it.each(allStrings(ADD_FUNDS).map((s) => [s]))("add funds: %s", (text) => {
    expect(copyProblems(text)).toEqual([]);
  });
  it.each(allStrings(RESULT_BALANCES).map((s) => [s]))("result balances: %s", (text) => {
    expect(copyProblems(text)).toEqual([]);
  });
  it.each(allStrings(TRADE_VIEW).map((s) => [s]))("trading view: %s", (text) => {
    expect(copyProblems(text)).toEqual([]);
  });
  it.each(allStrings(ORDER_READINESS).map((s) => [s]))("order readiness: %s", (text) => {
    expect(copyProblems(text)).toEqual([]);
  });
  it.each(allStrings(SIMPLE_TRADE).map((s) => [s]))("%s", (text) => {
    expect(copyProblems(text)).toEqual([]);
  });

  it("every term passes too", () => {
    for (const t of Object.values(TERMS)) expect(copyProblems(t)).toEqual([]);
  });

  it.each(allStrings(DEVICE_SETUP).map((s) => [s]))("device setup: %s", (text) => {
    expect(copyProblems(text)).toEqual([]);
  });
  it.each(allStrings(ORDER_RECOVERY).map((s) => [s]))("trade recovery: %s", (text) => {
    expect(copyProblems(text)).toEqual([]);
  });
  it.each(allStrings(HOSTING).map((s) => [s]))("static hosting: %s", (text) => {
    expect(copyProblems(text)).toEqual([]);
  });
  it.each(allStrings(DEVICE_ACCESS).map((s) => [s]))("device access: %s", (text) => {
    expect(copyProblems(text)).toEqual([]);
  });
  it.each(allStrings(DEVICE_REMOVAL).map((s) => [s]))("device removal: %s", (text) => {
    expect(copyProblems(text)).toEqual([]);
  });
});

describe("the checks catch what they exist to catch", () => {
  it("a long sentence", () => {
    expect(copyProblems("one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen.")).toHaveLength(1);
  });

  it("jargon, whole words only", () => {
    expect(copyProblems("Your market order was filled.")).toEqual(['jargon "market order"', 'jargon "fill"', 'jargon "filled"']);
    // Inflected forms are the same word.
    expect(copyProblems("Signed and deposited.")).toEqual(['jargon "deposit"', 'jargon "sign"']);
    // "sign" inside "design" or "signal" is not the word sign.
    expect(copyProblems("A design signal.")).toEqual([]);
  });

  it("promises the venue cannot always keep", () => {
    expect(copyProblems("Your funds are safe.")).toEqual(['promise "safe"']);
    expect(copyProblems("Trading is free and instant.")).toEqual(['promise "instant"', 'promise "free"']);
  });

  it("long words, but not coin tickers or numbers", () => {
    expect(copyProblems("Unfortunately this is unavailable.").some((p) => p.startsWith("long word"))).toBe(true);
    expect(copyProblems("You get about 12.3 PDEX for 99.80 USDT.")).toEqual([]);
  });

  it("counts syllables well enough to rank words", () => {
    expect(syllables("buy")).toBe(1);
    expect(syllables("money")).toBe(2);
    expect(syllables("available")).toBeGreaterThan(3);
  });
});
