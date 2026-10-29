import { describe, expect, it } from "vitest";

import { amountForShare, simpleQuote, type QuoteInput } from "./simpleQuote";

// PDEX/USDT: price step 0.0001 USDT, size step 0.1 PDEX, smallest order 5 USDT, taker fee 0.2%.
const market = { tick: "0.0001", lot: "0.1", minNotional: "5", takerFeeBps: 20 };
const book = {
  // Deliberately out of order: the book cache lists asks highest first.
  asks: [["0.8200", "1000"], ["0.8000", "50"], ["0.8100", "100"]],
  bids: [["0.7900", "40"], ["0.7800", "100"], ["0.7000", "1000"]],
};
const base: QuoteInput = { side: "buy", amount: "", available: "120", book, market, guardBps: 100 };
const q = (over: Partial<QuoteInput>) => simpleQuote({ ...base, ...over });

describe("buying with an amount to spend", () => {
  it("never spends more than typed: sizes the order at the guard price", () => {
    const deep = { ...book, asks: [["0.8000", "1000"]] };
    const r = q({ amount: "100", book: deep });
    if (r.kind !== "ok") throw new Error(r.kind);
    // Guard: best ask 0.80 + 1% = 0.808, on the tick.
    expect(r.limitPrice).toBe("0.808");
    // 100 / 0.808 = 123.76..., down to whole lots of 0.1.
    expect(r.qty).toBe("123.7");
    expect(Number(r.payMax)).toBeLessThanOrEqual(100);
    // At today's price it spends a little less than typed, and says so.
    expect(r.pay).toBe("98.96");
    expect(r.fillable).toBeNull();
  });

  it("buys only what the book offers inside the guard, and says how much that is", () => {
    const r = q({ amount: "100" });
    if (r.kind !== "ok") throw new Error(r.kind);
    // Only 50 PDEX are offered at or below 0.808.
    expect(r.qty).toBe("50");
    expect(r.pay).toBe("40");
    expect(r.fillable).toBe("40");
  });

  it("takes the fee from what the buyer gets, in the coin bought", () => {
    const r = q({ amount: "30" });
    if (r.kind !== "ok") throw new Error(r.kind);
    // 30 / 0.808 = 37.12... -> 37.1 PDEX, all at 0.80.
    expect(r.qty).toBe("37.1");
    expect(r.pay).toBe("29.68");
    expect(r.fee).toBe("0.0742");
    expect(r.get).toBe("37.0258");
    expect(r.fillable).toBeNull();
  });

  it("refuses more than the balance, naming the most", () => {
    expect(q({ amount: "500" })).toEqual({ kind: "over-balance", max: "120" });
  });

  it("names the smallest buy that will actually go through, not just the market's minimum", () => {
    // 5 USDT at the guard price 0.808 is 6.188 PDEX: the smallest whole-lot order is 6.2 PDEX = 5.0096 USDT.
    expect(q({ amount: "2" })).toEqual({ kind: "below-min", min: "5.0096" });
    // Typing exactly the minimum is still under it once sized at the guard price; it must not loop.
    expect(q({ amount: "5" })).toEqual({ kind: "below-min", min: "5.0096" });
    expect(q({ amount: "5.0096" }).kind).toBe("ok");
  });

  it("says the book is too thin, not that the amount is too small, when only crumbs are on offer", () => {
    const thin = { ...book, asks: [["0.8000", "0.5"]] };
    expect(q({ amount: "100", book: thin })).toEqual({ kind: "too-thin" });
  });

  it("keeps the order on the tick and inside the guard when the tick is wider than 1%", () => {
    // A price step of 0.05 on a 0.80 price: the guard floors back to the best ask itself.
    const r = q({ amount: "30", market: { ...market, tick: "0.05" } });
    if (r.kind !== "ok") throw new Error(r.kind);
    expect(r.limitPrice).toBe("0.8");
  });

  it("Max with the whole balance never asks for more than the balance", () => {
    const deep = { ...book, asks: [["0.8000", "1000"]] };
    const r = q({ amount: "120", book: deep });
    if (r.kind !== "ok") throw new Error(r.kind);
    expect(Number(r.payMax)).toBeLessThanOrEqual(120);
  });

  it("works with a size step that is not a power of ten", () => {
    const r = q({ amount: "30", market: { ...market, lot: "0.25" } });
    if (r.kind !== "ok") throw new Error(r.kind);
    // 30 / 0.808 = 37.12..., down to a multiple of 0.25.
    expect(r.qty).toBe("37");
  });

  it("says nobody is selling when the ask side is empty", () => {
    expect(q({ amount: "10", book: { ...book, asks: [] } })).toEqual({ kind: "no-liquidity" });
  });

  it("waits for the book rather than quoting from nothing", () => {
    expect(q({ amount: "10", book: null })).toEqual({ kind: "loading" });
  });

  it("does not invent a fee it was not told", () => {
    const r = q({ amount: "30", market: { ...market, takerFeeBps: null } });
    if (r.kind !== "ok") throw new Error(r.kind);
    expect(r.fee).toBeNull();
    expect(r.get).toBe(r.qty);
  });

  it("keeps an unknown balance unknown instead of refusing", () => {
    expect(q({ amount: "30", available: null }).kind).toBe("ok");
  });
});

describe("selling an amount of the coin", () => {
  const s = (over: Partial<QuoteInput>) => q({ side: "sell", available: "200", ...over });

  it("sells at no less than the guard price, and the fee comes out of the USDT", () => {
    const r = s({ amount: "30" });
    if (r.kind !== "ok") throw new Error(r.kind);
    // Guard: best bid 0.79 - 1% = 0.7821, up to the tick.
    expect(r.limitPrice).toBe("0.7821");
    expect(r.qty).toBe("30");
    expect(r.get).toBe("23.6526"); // 30 x 0.79 = 23.7, less 0.2%
    expect(r.fee).toBe("0.0474");
    expect(r.dust).toBeNull();
  });

  it("sells only what the bids inside the guard take", () => {
    const r = s({ amount: "100" });
    if (r.kind !== "ok") throw new Error(r.kind);
    expect(r.qty).toBe("40");
    expect(r.fillable).toBe("40");
  });

  it("names a crumb below the smallest size instead of leaving it silently", () => {
    const r = s({ amount: "30.05" });
    if (r.kind !== "ok") throw new Error(r.kind);
    expect(r.qty).toBe("30");
    expect(r.dust).toBe("0.05");
  });

  it("refuses an amount below one lot", () => {
    expect(s({ amount: "0.05" })).toEqual({ kind: "below-lot", lot: "0.1" });
  });

  it("says nobody is buying when the bid side is empty", () => {
    expect(s({ amount: "10", book: { ...book, bids: [] } })).toEqual({ kind: "no-liquidity" });
  });

  it("names the smallest sale by value", () => {
    // 5 USDT at the guard price 0.7821 is 6.39... PDEX, up to the lot.
    expect(s({ amount: "6" })).toEqual({ kind: "below-min", min: "6.4" });
  });

  it("says the book is too thin when the bids inside the guard are below the smallest sale", () => {
    expect(s({ amount: "30", book: { ...book, bids: [["0.7900", "2"]] } })).toEqual({ kind: "too-thin" });
  });
});

describe("what the user typed", () => {
  it("treats nothing and zero as nothing yet, and junk as junk", () => {
    expect(q({ amount: "" }).kind).toBe("empty");
    expect(q({ amount: "0" }).kind).toBe("empty");
    expect(q({ amount: "abc" }).kind).toBe("invalid");
  });
});

describe("amountForShare", () => {
  it("cuts a share down to the coin's places, never up", () => {
    expect(amountForShare("120.555555", 25, 2)).toBe("30.13");
    expect(amountForShare("1", 33, 2)).toBe("0.33");
  });

  it("Max is the whole balance", () => {
    expect(amountForShare("120.555555", 100, 6)).toBe("120.555555");
  });

  it("has no share of an unknown balance", () => {
    expect(amountForShare(null, 50, 2)).toBeNull();
  });
});
