import { expect, it } from "vitest";
import type { Market } from "@orderbook/core/utils/orderbookService";
import { captureOrder, reviewMatches } from "./advancedReview";
import type { AdvancedDraft } from "./draft";

const market = { id: "a-b", baseAsset: { id: "a", ticker: "A", decimal: 2 }, quoteAsset: { id: "b", ticker: "B", decimal: 2 },
  orderTerms: { lot: "25", tick: "1", minNotional: "100" }, makerFeeBps: 10, takerFeeBps: 20 } as Market;
const draft: AdvancedDraft = { amount: "9007199254740993.25", price: "2", type: "LIMIT", side: "Bid", postOnly: true, expiry: "1h" };
const book = { asks: [["2", "10"]], bids: [["1", "10"]] };

it("freezes exact signed values, both asset definitions and the expiry shown on review", () => {
  const m = { ...market, baseAsset: { ...market.baseAsset }, orderTerms: { ...market.orderTerms! } };
  const a = captureOrder(m, draft, null, 1234)!;
  m.baseAsset.decimal = 8; m.orderTerms.lot = "50";
  expect(a.order.market.baseAsset.decimal).toBe(2); expect(a.order.market.orderTerms?.lot).toBe("25");
  expect(a.order).toMatchObject({ amount: draft.amount, price: "2", side: "Bid", orderType: "LIMIT", postOnly: true, expiresAtMs: 3601234 });
  expect(a.total).toBe("18014398509481986.5");
  expect(reviewMatches(a, captureOrder(m, draft, null, 2000), 2000)).toBe(false);
});

it("compares the whole decision and rejects expired or backwards time", () => {
  const a = captureOrder(market, draft, null, 1000)!;
  const latest = captureOrder(market, draft, null, 3000);
  expect(reviewMatches(a, latest, 3000)).toBe(true);
  for (const now of [999, 61000]) expect(reviewMatches(a, latest, now)).toBe(false);
  for (const changed of [{ side: "Ask" }, { price: "3" }, { amount: "2" }, { expiry: "1d" }, { tif: "ioc" }, { postOnly: false }] as Partial<AdvancedDraft>[])
    expect(reviewMatches(a, captureOrder(market, { ...draft, ...changed }, book, 3000), 3000)).toBe(false);
});

it("requires a whole market estimate and carries only the venue's market fields", () => {
  const d = { ...draft, type: "MARKET" as const, amount: "5" };
  const a = captureOrder(market, d, book, 1000)!;
  expect(a.total).toBe("10"); expect(a.order.price).toBe("0"); expect(a.order).not.toHaveProperty("expiresAtMs");
  expect(captureOrder(market, { ...d, amount: "11" }, book, 1000)).toBeNull();
  expect(captureOrder(market, d, null, 1000)).toBeNull();
  expect(reviewMatches(a, captureOrder(market, d, { ...book, asks: [["3", "10"]] }, 2000), 2000)).toBe(false);
});

it("invalidates a new fee rate even when both estimates round to the same coin unit", () => {
  const small = { ...draft, amount: "0.5" };
  const a = captureOrder(market, small, null, 1000)!;
  const changed = captureOrder({ ...market, takerFeeBps: 21 }, small, null, 1001)!;
  expect(changed.takerFee).toBe(a.takerFee);
  expect(reviewMatches(a, changed, 1001)).toBe(false);
});
