import { expect, expectTypeOf, it } from "vitest";
import { NOTIFICATIONS } from "../../constants/notifications";
import { toBalance } from "./venue/mapping";
import type { Balance, Order, PublicTrade, Trade, Transaction } from "./types";

it("uses the venue's exact transfer amount before its legacy numeric display field", () => {
  const amountText = "9007199254740993.000001";
  const legacy: Transaction = {
    txType: "DEPOSIT", amount: Number(amountText), fee: 0, timestamp: new Date(0),
    status: "PENDING", asset: { id: "local:7", ticker: "VQ", name: "Venue Quote", decimal: 6 },
    isReverted: false, stid: 1,
  };
  const exact: Transaction = { ...legacy, amountText };
  expect(NOTIFICATIONS.transferToTradingAccount(exact).message).toBe("Add funds: 9007199254740993.000001 VQ");
  expect(NOTIFICATIONS.transferToTradingAccount(legacy).message).toBe("Add funds: VQ");
});

it("preserves confirmed zero and the smallest held unit on the public balance record", () => {
  const asset = { id: "local:7", ticker: "VQ", name: "Venue Quote", decimal: 6 };
  const balance: Balance = toBalance({ asset: asset.id, free: "0", reserved: "1" }, asset);
  expect(balance.freeText).toBe("0");
  expect(balance.reservedText).toBe("0.000001");
});

it("keeps gateway execution terms exact and optional on older trade records", () => {
  expectTypeOf<Pick<Trade, "execution">>().toEqualTypeOf<{
    execution?: { role: "maker" | "taker"; price: string; lots: string };
  }>();
});

it("allows legacy trade rows and represents exact proceeds as decimal strings", () => {
  expectTypeOf<Trade["received"]>().toEqualTypeOf<
    { coin: string; gross: string; fee: string; net: string | null } | undefined
  >();
});

it("allows older trades to omit the executed base amount", () => {
  expectTypeOf<Trade["base_qty"]>().toEqualTypeOf<string | undefined>();
  expectTypeOf<Pick<Trade, "base_qty">>().toEqualTypeOf<{ base_qty?: string }>();
});

it("supports decimal history prices alongside older numeric-only records", () => {
  expectTypeOf<Pick<Order, "priceText">>().toEqualTypeOf<{ priceText?: string | null }>();
  expectTypeOf<Pick<Trade, "priceText">>().toEqualTypeOf<{ priceText?: string }>();
});

it("allows older transfer rows to omit the exact deposit log nonce", () => {
  expectTypeOf<Pick<Transaction, "ingressNonce">>().toEqualTypeOf<{ ingressNonce?: string }>();
});

it("allows older transfer rows to omit the finalized deposit log block hash", () => {
  expectTypeOf<Pick<Transaction, "logReadBlock">>().toEqualTypeOf<{ logReadBlock?: string }>();
});

it("allows older order records to omit the live remaining quantity", () => {
  expectTypeOf<Pick<Order, "remainingQuantity">>().toEqualTypeOf<{ remainingQuantity?: string }>();
});

it("accepts current and historical expiry words on a withdrawal without announcing a credit", () => {
  const statuses: Transaction["status"][] = ["EXPIRED: claims closed", "RETURNED: credited back to your trading balance"];
  for (const status of statuses) {
    const tx: Transaction = { txType: "WITHDRAW", status, asset: { id: "native", ticker: "UNIT", name: "Unit", decimal: 12 },
      amountText: "2", amount: 2, fee: NaN, timestamp: new Date(NaN), stid: 2, isReverted: false };
    expect(NOTIFICATIONS.transferToFundingAccount(tx).description).toBe(
      "Time to collect has run out. The coins go back to your balance on the exchange. Check Funds.");
  }
});

it("keeps exact public trade price and size optional on older records", () => {
  expectTypeOf<Pick<PublicTrade, "priceText" | "qtyText">>().toEqualTypeOf<{
    priceText?: string;
    qtyText?: string;
  }>();
});
