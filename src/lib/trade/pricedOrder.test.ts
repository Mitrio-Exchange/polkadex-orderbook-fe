import { expect, it } from "vitest";
import { pricedFundsProblem, priceMarketKey } from "./pricedOrder";
import type { Market } from "@orderbook/core/utils/orderbookService";

it("compares exact available funds without rounding up across the limit", () => {
  expect(pricedFundsProblem("9007199254740993.01", "9007199254740993.01")).toBeNull();
  expect(pricedFundsProblem("9007199254740993.01", "9007199254740993.00")).toBe("short");
  expect(pricedFundsProblem("0.000000000000000001", "0")).toBe("short");
});
it.each([null, "", "NaN", "-1", "1e8", "Infinity"])("keeps an unread or invalid balance unknown: %s", available => {
  expect(pricedFundsProblem("1", available)).toBe("unknown");
});
it("pins the market and its money rules, without tying a review to ticker updates", () => {
  const market = { id: "native-local:7", baseAsset: { id: "native", ticker: "BASE", decimal: 12 },
    quoteAsset: { id: "local:7", ticker: "QUOTE", decimal: 6 },
    orderTerms: { lot: "100000000000", tick: "10", minNotional: "5000000" } } as Market;
  const key = priceMarketKey(market);
  expect(priceMarketKey({ ...market, makerFeeBps: 1 })).toBe(key);
  expect(priceMarketKey({ ...market, orderTerms: { ...market.orderTerms!, tick: "20" } })).not.toBe(key);
  expect(priceMarketKey({ ...market, baseAsset: { ...market.baseAsset, decimal: 10 } })).not.toBe(key);
  expect(priceMarketKey({ ...market, id: "other" })).not.toBe(key);
  expect(priceMarketKey(undefined)).not.toBe(key);
});
