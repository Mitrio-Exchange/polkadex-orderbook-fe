import { describe, expect, it } from "vitest";

import { copyProblems } from "@/copy/check";
import { simpleQuote } from "@/lib/trade/simpleQuote";

import { actionLabel, fieldLine, resultView, reviewLines, type Coins } from "./messages";

const coins: Coins = { base: "PDEX", quote: "USDT", basePlaces: 4, quotePlaces: 2 };
const market = { tick: "0.0001", lot: "0.1", minNotional: "5", takerFeeBps: 20 };
const book = { asks: [["0.8000", "50"], ["0.8100", "100"]], bids: [["0.7900", "40"]] };
const quote = (side: "buy" | "sell", amount: string, available = "120") =>
  simpleQuote({ side, amount, available, book, market, guardBps: 100 });

describe("the line under the amount field", () => {
  it("says the most you can spend, rounded down", () => {
    expect(fieldLine(quote("buy", "500"), "buy", coins)).toEqual({ text: "You can spend up to 120 USDT.", blocks: true });
  });

  it("says the smallest buy and the smallest sale in the right coin", () => {
    expect(fieldLine(quote("buy", "2"), "buy", coins)?.text).toBe("The smallest buy is 5 USDT.");
    expect(fieldLine(quote("sell", "0.05", "200"), "sell", coins)?.text).toBe("The smallest sale is 0.1 PDEX.");
  });

  it("offers what the book can take inside the guard, without blocking", () => {
    expect(fieldLine(quote("buy", "100"), "buy", coins)).toEqual({
      text: "Right now you can buy about 40 USDT worth at a fair price.",
      blocks: false,
    });
  });

  it("names a crumb that stays behind on a sale", () => {
    expect(fieldLine(quote("sell", "30.05", "200"), "sell", coins)?.text).toBe("0.05 PDEX is too small to sell. It stays in your funds.");
  });

  it("is quiet when there is nothing to say", () => {
    expect(fieldLine(quote("buy", ""), "buy", coins)).toBeNull();
    expect(fieldLine(quote("buy", "30"), "buy", coins)).toBeNull();
  });
});

describe("the main button", () => {
  it("says the action and the coin", () => {
    const q = quote("buy", "30");
    if (q.kind !== "ok") throw new Error(q.kind);
    expect(actionLabel(q, "buy", coins)).toBe("Buy PDEX");
  });

  it("says the smaller amount when only that is available", () => {
    const q = quote("buy", "100");
    if (q.kind !== "ok") throw new Error(q.kind);
    expect(actionLabel(q, "buy", coins)).toBe("Buy 40 USDT worth");
  });
});

describe("the review", () => {
  it("names both sides, the fee in the coin received, and the cap", () => {
    const q = quote("buy", "30");
    if (q.kind !== "ok") throw new Error(q.kind);
    expect(reviewLines(q, "buy", coins)).toEqual({
      title: "Buy PDEX?",
      payLabel: "You pay",
      pay: "about 29.68 USDT",
      get: "about 37.0258 PDEX",
      fee: "about 0.0742 PDEX",
      cap: "Never more than 29.98 USDT.",
    });
  });
});

describe("the result", () => {
  const summary = { orderId: 1, base: "37.1", quote: "29.68", fee: "0.0742", feeIn: "base" as const };

  it("says what you got and what you paid", () => {
    expect(resultView({ ...summary, outcome: "all" }, "buy", coins)).toEqual({
      tone: "good",
      headline: "You bought 37.1 PDEX for 29.68 USDT.",
      detail: null,
    });
  });

  it("says why it stopped, and that the rest is still yours", () => {
    expect(resultView({ ...summary, outcome: "part" }, "buy", coins).detail).toBe(
      "The price moved, so we stopped. The rest of your USDT is still yours."
    );
  });

  it("says nothing was bought, without calling it an error", () => {
    expect(resultView({ ...summary, outcome: "none" }, "buy", coins)).toMatchObject({ tone: "warn" });
  });

  it("says a failure plainly, with the reason", () => {
    expect(resultView({ error: "New orders are paused." }, "sell", coins)).toEqual({
      tone: "bad",
      headline: "That did not work. Nothing was sold.",
      detail: "New orders are paused.",
    });
  });

  it("every sentence it builds passes the copy checks", () => {
    for (const outcome of ["all", "part", "none"] as const) {
      for (const side of ["buy", "sell"] as const) {
        const v = resultView({ ...summary, outcome }, side, coins);
        expect(copyProblems(v.headline)).toEqual([]);
        if (v.detail) expect(copyProblems(v.detail)).toEqual([]);
      }
    }
  });
});
