import { describe, expect, it } from "vitest";
import { advancedSizing, feeRate, groupLevels } from "./advancedSizing";
import type { AdvancedDraft } from "./draft";

const market = {
  baseAsset: { decimal: 2 }, quoteAsset: { decimal: 2 },
  orderTerms: { lot: "25", tick: "1", minNotional: "100" },
  makerFeeBps: 10, takerFeeBps: 25,
};
const draft: AdvancedDraft = { side: "Bid", type: "LIMIT", price: "2", amount: "25" };
const book = { asks: [["4", "10"], ["2", "5"]], bids: [["2", "8"], ["4", "2"]] };
const sizing = (changes: Partial<AdvancedDraft> = {}, balance: string | null = "50.99") =>
  advancedSizing(market, { ...draft, ...changes }, balance, book);

describe("advanced order sizing", () => {
  it("cuts buy budgets to exact lots at the limit, above the safe integer boundary", () => {
    const q = sizing({}, "18014398509481987.49");
    expect(q.quantityFor(100)).toBe("9007199254740993.5");
    expect(sizing().quantityFor(25)).toBe("6.25");
    expect(sizing().percent).toBe(98);
  });
  it("sizes sells from base units and estimates fees in the coin received", () => {
    const q = sizing({ side: "Ask" });
    expect(q.quantityFor(50)).toBe("25.25");
    expect(q.makerFee).toBe("0.05");
    expect(q.takerFee).toBe("0.12");
    expect(sizing().makerFee).toBe("0.02");
    expect(sizing().takerFee).toBe("0.06");
  });
  it("walks cheapest asks first and caps market buys at visible depth", () => {
    const q = sizing({ type: "MARKET", amount: "8", price: "150" }, "22.99");
    expect(q.quantityFor(100)).toBe("8");
    expect(q.total).toBe("22");
    expect(q.percent).toBe(95);
    expect(sizing({ type: "MARKET" }, "1000").quantityFor(100)).toBe("15");
  });
  it("values sells at the highest bids and withholds partial-depth totals and fees", () => {
    expect(sizing({ type: "MARKET", side: "Ask", amount: "5" })).toMatchObject({ total: "14", takerFee: "0.03" });
    expect(sizing({ type: "MARKET", side: "Ask", amount: "11" })).toMatchObject({ total: null, takerFee: null });
  });
  it("distinguishes unknown rates and budgets from zero and refuses invalid steps and small shares", () => {
    expect([feeRate(0), feeRate(25), feeRate(undefined)]).toEqual(["0%", "0.25%", null]);
    expect(sizing({}, null).quantityFor(100)).toBeNull();
    expect(sizing({}, "0.01").quantityFor(100)).toBeNull();
    expect(sizing({ price: "2.01" }).quantityFor(100)).toBeNull();
    expect(sizing({ amount: "0.26" }).makerFee).toBeNull();
    expect(advancedSizing({ ...market, orderTerms: undefined }, draft, "50", book).quantityFor(100)).toBeNull();
    expect(advancedSizing({ ...market, makerFeeBps: undefined, takerFeeBps: 0 }, draft, "50", book)).toMatchObject({ makerFee: null, takerFee: "0" });
    expect(advancedSizing(market, { ...draft, type: "MARKET" }, "50", null).quantityFor(100)).toBeNull();
  });
});

it("refuses a whole per-lot price that lies between two venue ticks", () => {
  const rules = { ...market, orderTerms: { ...market.orderTerms, tick: "5" } };
  const q = (price: string) => advancedSizing(rules, { ...draft, price }, "50", null).quantityFor(100);
  expect(q("2")).toBe("25");
  expect(q("2.04")).toBeNull();
});

describe("grouped order book", () => {
  it.each([10, 100] as const)("keeps positive bids under the first %ix boundary as a range with their exact size", multiple => {
    const bound = multiple === 10 ? "0.4" : "4";
    const low = multiple === 10 ? "0.36" : "3.96";
    const high = multiple === 10 ? "0.8" : "8";
    const rows = [[low, "0.25"], [high, "2"], ["0.04", "9007199254740993.25"], [bound, "1"]];
    const before = rows.map(row => [...row]);
    expect(groupLevels(market, rows, "Bid", multiple)).toEqual([
      [high, "2"], [bound, "1"], { below: bound, amount: "9007199254740993.5" },
    ]);
    expect(groupLevels(market, [[low, "0.25"]], "Ask", multiple)).toEqual([[bound, "0.25"]]);
    expect(rows).toEqual(before);
  });

  it("preserves the first boundary in plain decimal text and never treats a zero or missing price as a range", () => {
    const fine = { ...market, baseAsset: { decimal: 0 }, quoteAsset: { decimal: 38 },
      orderTerms: { lot: "1", tick: "1", minNotional: "1" } };
    const tick = "0." + "0".repeat(37) + "1";
    expect(groupLevels(fine, [[tick, "1"]], "Bid", 10)).toEqual([{ below: "0." + "0".repeat(36) + "1", amount: "1" }]);
    for (const price of ["0", "", "unknown"]) expect(groupLevels(fine, [[price, "1"]], "Bid", 10)).toBeNull();
    expect(groupLevels({ ...fine, orderTerms: undefined }, [[tick, "1"]], "Bid", 10)).toBeNull();
  });

  it("can describe a finite range beyond the price field's 38 places without offering it for selection", () => {
    const fine = { baseAsset: { decimal: 0 }, quoteAsset: { decimal: 38 },
      orderTerms: { lot: "4", tick: "1", minNotional: "1" } };
    const unit = "0." + "0".repeat(37) + "1";
    const bound = "0." + "0".repeat(37) + "25";
    expect(groupLevels(fine, [[unit, "4"]], "Bid", 10)).toEqual([{ below: bound, amount: "4" }]);
  });

  it.each(["Bid", "Ask"] as const)("does not turn an inexact %s boundary into a selectable price", side => {
    const fine = { baseAsset: { decimal: 0 }, quoteAsset: { decimal: 38 },
      orderTerms: { lot: "4", tick: "1", minNotional: "1" } };
    const unit = "0." + "0".repeat(37);
    const rows = side === "Bid" ? [[unit + "1", "4"], [unit + "3", "4"]] : [[unit + "1", "4"]];
    expect(groupLevels(fine, rows, side, 10)).toBeNull();
    if (side === "Bid") expect(groupLevels(fine, [[unit + "3", "4"]], side, 10)).toBeNull();
    expect(groupLevels(fine, [[unit + "5", "4"]], side, 10)).toEqual([[unit + "5", "4"]]);
  });

  it("does not present a truncated repeating first boundary as an exact price", () => {
    const thirds = { baseAsset: { decimal: 0 }, quoteAsset: { decimal: 0 },
      orderTerms: { lot: "3", tick: "1", minNotional: "1" } };
    // A price of one per coin is three quote units per lot. The boundary is ten thirds.
    expect(groupLevels(thirds, [["1", "3"]], "Bid", 10)).toBeNull();
  });

  // One venue tick represents 0.04 per whole base coin on this market.
  it("rounds asks up and bids down, sums exact sizes before sorting, and keeps exact boundaries", () => {
    const rows = [["1.24","0.25"],["1.2","9007199254740993.25"],["1.28","0.5"]];
    expect(groupLevels(market, rows, "Ask", 10)).toEqual([["1.2","9007199254740993.25"],["1.6","0.75"]]);
    expect(groupLevels(market, rows, "Bid", 10)).toEqual([["1.2","9007199254740994"]]);
    expect(groupLevels(market, rows, "Ask", 100)).toEqual([["4","9007199254740994"]]);
    expect(groupLevels(market, [["9007199254740993.24","1"]], "Bid", 10)).toEqual([["9007199254740993.2","1"]]);
  });
  it("keeps an unreadable group distinct from an empty side", () => {
    expect(groupLevels(market, [], "Ask", 10)).toEqual([]);
    const coarse = { ...market, orderTerms: { ...market.orderTerms, tick: "5" } };
    expect(groupLevels(coarse, [["1.24","1"]], "Ask", 10)).toBeNull();
    expect(groupLevels(market, [["1.21","1"]], "Ask", 10)).toBeNull();
    expect(groupLevels(market, [["1.2","unknown"]], "Bid", 10)).toBeNull();
    expect(groupLevels({...market, orderTerms: undefined}, [], "Bid", 100)).toBeNull();
  });
});
