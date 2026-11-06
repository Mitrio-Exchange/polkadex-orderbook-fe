import { expect, it } from "vitest";
import { draftTotal, priceDraft } from "./priceDraft";

const market = { baseAsset: { decimal: 12 }, quoteAsset: { decimal: 6 }, orderTerms: { lot: "100000000000", tick: "10", minNotional: "5000000" } };
const quote = (amount = "30", price = "0.8", side: "buy" | "sell" = "buy", rules = market) => priceDraft({ amount, price, side, market: rules });

it("converts quote spending into base quantity at the chosen price, not the last price", () => {
  expect(quote()).toEqual({ kind: "ready", draft: { side: "Bid", type: "LIMIT", amount: "37.5", price: "0.8" }, pay: "30", value: "30", left: "0" });
  expect(quote("30", "2")).toMatchObject({ draft: { amount: "15", price: "2" } });
});
it("rounds buys and sells down to lots and shows the unspent part in the paying coin", () => {
  expect(quote("30.01")).toMatchObject({ draft: { amount: "37.5" }, pay: "30", left: "0.01" });
  expect(quote("12.35", "0.8", "sell")).toMatchObject({ draft: { side: "Ask", amount: "12.3" }, pay: "12.3", value: "9.84", left: "0.05" });
});
it("names the smallest payable amount after whole-lot rounding", () => {
  expect(quote("5")).toEqual({ kind: "small", minimum: "5.04" });
  expect(quote("5.04")).toMatchObject({ kind: "ready", draft: { amount: "6.3" } });
  expect(quote("6.2", "0.8", "sell")).toEqual({ kind: "small", minimum: "6.3" });
});
it("never rounds the user's price onto a different tick", () => {
  expect(quote("30", "0.80001")).toEqual({ kind: "step" });
  expect(quote("30", "0.8001")).toMatchObject({ kind: "ready", draft: { price: "0.8001" } });
});
it.each(["", "0", "-1", "NaN", "1e2", "1".repeat(101), "0.0000001"])("refuses invalid or unrepresentable spending: %s", amount => {
  expect(quote(amount)).toEqual({ kind: "amount" });
});
it.each(["", "0", "-1", "NaN", "1e2", "1".repeat(101)])("refuses invalid prices: %s", price => {
  expect(quote("30", price)).toEqual({ kind: "price" });
});
it("requires raw integer market terms instead of guessing from float display steps", () => {
  expect(priceDraft({ amount: "30", price: "0.8", side: "buy", market: { ...market, orderTerms: undefined } })).toEqual({ kind: "details" });
  for (const orderTerms of [{ ...market.orderTerms, lot: "0" }, { ...market.orderTerms, tick: "oops" }, { ...market.orderTerms, minNotional: "-1" }]) {
    expect(quote("30", "0.8", "buy", { ...market, orderTerms })).toEqual({ kind: "details" });
  }
  for (const decimal of [-1, 39, 1.5, NaN]) {
    expect(quote("30", "0.8", "buy", { ...market, baseAsset: { decimal } })).toEqual({ kind: "details" });
  }
});
it("displays exact Advanced products and refuses missing or malformed operands", () => {
  expect(draftTotal("0.8", "11258999068426241.3")).toBe("9007199254740993.04");
  expect(draftTotal("0.00000000000000000001", "0.00000000000000000001")).toBe(`0.${"0".repeat(39)}1`);
  expect(draftTotal("2", "0")).toBe("0");
  for (const amount of [null, "", "bad", "1".repeat(101)]) expect(draftTotal("1", amount)).toBeNull();
});
it("preserves large units and 38-decimal amounts, with checked u128 outputs", () => {
  const rules = { baseAsset: { decimal: 0 }, quoteAsset: { decimal: 0 }, orderTerms: { lot: "1", tick: "1", minNotional: "0" } };
  expect(quote("9007199254740993", "1", "buy", rules)).toMatchObject({ draft: { amount: "9007199254740993" } });
  const max = ((1n << 128n) - 1n).toString();
  expect(quote(max, "2", "sell", rules)).toEqual({ kind: "large" });
  expect(quote(max, "1", "buy", rules)).toMatchObject({ draft: { amount: max } });
  const tiny = `0.${"0".repeat(37)}1`;
  const fine = { ...rules, baseAsset: { decimal: 38 }, quoteAsset: { decimal: 38 } };
  expect(quote(tiny, "1", "buy", fine)).toMatchObject({ draft: { amount: tiny }, pay: tiny });
});
it("works with non-terminating per-coin tick ratios when the chosen price is representable", () => {
  const rules = { baseAsset: { decimal: 0 }, quoteAsset: { decimal: 0 }, orderTerms: { lot: "3", tick: "1", minNotional: "0" } };
  expect(quote("10", "1", "buy", rules)).toMatchObject({ draft: { amount: "9" }, pay: "9", left: "1" });
  expect(quote("10", "0.333333333333333333", "buy", rules)).toEqual({ kind: "step" });
});
it("never spends more than the budget across many whole-lot rounding boundaries", () => {
  for (let budget = 1; budget <= 250; budget++) {
    const rules = { baseAsset: { decimal: 0 }, quoteAsset: { decimal: 0 }, orderTerms: { lot: "3", tick: "1", minNotional: "0" } };
    const result = quote(String(budget), "7", "buy", rules);
    if (result.kind !== "ready") { expect(budget).toBeLessThan(21); continue; }
    expect(BigInt(result.pay)).toBeLessThanOrEqual(BigInt(budget));
    expect(BigInt(result.draft.amount) % 3n).toBe(0n);
    expect(BigInt(result.pay) + BigInt(result.left)).toBe(BigInt(budget));
  }
});
