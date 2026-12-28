import { TERMS } from "@/copy/terms";
import { describe, expect, it } from "vitest";

import { copyProblems } from "@/copy/check";
import { SIMPLE_TRADE as T } from "@/copy/simpleTrade";
import { DEVICE_TRADE as D } from "@/copy/deviceTrade";
import { ORDER_READINESS as R } from "@/copy/orderReadiness";
import { simpleQuote } from "@/lib/trade/simpleQuote";

import { actionLabel, fieldLine, plainReason, resultView, reviewLines, type Coins } from "./messages";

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
    // 5 USDT at the guard price 0.808 is 6.188 PDEX, so the smallest whole-lot order is 6.2 PDEX = 5.0096 USDT.
    expect(fieldLine(quote("buy", "2"), "buy", coins)?.text).toBe("The smallest buy is 5.01 USDT.");
    expect(fieldLine(quote("buy", "5"), "buy", coins)?.text).toBe("The smallest buy is 5.01 USDT.");
    expect(fieldLine(quote("sell", "0.05", "200"), "sell", coins)?.text).toBe("The smallest sale is 0.1 PDEX.");
    expect(fieldLine(quote("sell", "3", "200"), "sell", coins)?.text).toBe("The smallest sale is 6.4 PDEX.");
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
  it.each([
    ["order_preflight_unavailable", R.notSent], ["order_preflight_paused", R.notSentPaused],
    ["order_preflight_stopped", R.notSentStopped],
  ])("names %s as not sent only for the preflight's local invalid failure", (reason, detail) => {
    expect(resultView({ error: { kind: "invalid", reason, message: "changed" } }, "buy", coins))
      .toMatchObject({ tone: "bad", headline: T.failedBuy, detail });
    expect(resultView({ error: { kind: "network", reason, message: "lost reply" } }, "buy", coins))
      .toMatchObject({ tone: "warn", headline: T.unknownResult });
  });
  const summary = { orderId: 1, base: "37.1", quote: "29.68", fee: "0.0742", feeIn: "base" as const };

  it.each(["network", "server", "malformed", "unknown", "unavailable", "log_failed", "future_kind"])(
    "checks History before interpreting any reason on an uncertain %s write", (kind) => {
      for (const reason of [undefined, "order_storage", "order_coordination", "InsufficientFunds"]) {
        expect(plainReason({ kind, reason, message: "lost reply" })).toBe(T.unknownResult);
      }
    }
  );

  it.each(["network", "server", "malformed", "unknown", "unavailable", "log_failed"])(
    "%s cannot establish that nothing traded", (kind) => {
      for (const side of ["buy", "sell"] as const) {
        const result = resultView({ error: { kind, message: "lost response" } }, side, coins);
        expect(result).toMatchObject({ tone: "warn", headline: T.unknownResult });
        expect(result.headline).not.toBe(side === "buy" ? T.failedBuy : T.failedSell);
      }
    }
  );

  it.each([
    ["BelowMinNotional", "tooSmall"],
    ["VenueHalted", "halted"],
    ["MarketDisabled", "marketClosed"],
    ["UnknownMarket", "marketClosed"],
  ] as const)("uses %s without depending on its sentence", (reason, words) => {
    expect(plainReason({ kind: "rejected", reason, message: "wording changed" })).toBe(T.why[words]);
  });

  it.each([
    ["ProxyExpired", "expired"], ["ProxyNotRegistered", "unlinked"], ["NotRegistered", "unregistered"],
    ["DailyNotionalExceeded", "window"], ["OrderNotionalExceeded", "perTrade"], ["OutOfScopeMarket", "pair"],
  ] as const)("gives %s its own device explanation", (reason, issue) => {
    expect(plainReason({ kind: "rejected", reason, message: "changed words" })).toBe(D.reason[issue]);
  });

  it.each([
    ["InsufficientFunds", /check.*balance/i],
    ["MarketDisabled", /choose.*pair|another market/i],
    ["UnknownMarket", /choose.*pair|another market/i],
    ["VenueHalted", /check back|wait/i],
    ["ZeroPrice", /price.*above zero/i],
    ["PriceNotOnTick", /price.*step/i],
    ["ZeroQty", /amount.*above zero/i],
    ["QtyNotOnLot", /amount.*step/i],
    ["AlreadyExpired", /time|end date/i],
  ] as const)("gives a concrete remedy for %s without guessing at a missing reply", (reason, remedy) => {
    const error = { kind: "rejected", reason, message: "private server text" };
    const detail = plainReason(error);
    expect(detail).toMatch(remedy);
    expect(detail).not.toMatch(/private server text|still updating/i);
    expect(copyProblems(detail)).toEqual([]);
    expect(resultView({ error: { ...error, kind: "network" } }, "buy", coins))
      .toEqual({ tone: "warn", headline: T.unknownResult, detail: null });
  });

  it("does not send a user to another pair when the entire exchange has stopped", () => {
    expect(plainReason({ kind: "rejected", reason: "VenueHalted", message: "server" }))
      .not.toBe(plainReason({ kind: "rejected", reason: "MarketDisabled", message: "server" }));
  });

  it("keeps a legacy halt separate from a closed pair when the reason name is missing", () => {
    expect(plainReason({ kind: "rejected", message: "The venue is halted and takes no new orders." })).toBe(T.why.stopped);
    expect(plainReason({ kind: "rejected", message: "This market is not trading at the moment." })).toBe(T.why.marketClosed);
  });

  it("does not misclassify a new named refusal using an old sentence", () => {
    expect(plainReason({ kind: "rejected", reason: "FutureReason", message: "Your trading balance does not cover this order." }))
      .toBe(T.why.other);
  });

  it("says what you got after the fee, and what you paid", () => {
    expect(resultView({ ...summary, outcome: "all" }, "buy", coins)).toEqual({
      tone: "good",
      headline: "You bought 37.0258 PDEX for 29.68 USDT.",
      detail: null,
    });
  });

  it("a seller gets the USDT after the fee", () => {
    const sold = { orderId: 2, base: "10", quote: "7.9", fee: "0.0158", feeIn: "quote" as const, outcome: "all" as const };
    expect(resultView(sold, "sell", coins).headline).toBe("You sold 10 PDEX for 7.88 USDT.");
  });

  it("does not say nothing happened when it cannot tell", () => {
    expect(resultView({ ...summary, outcome: "unknown" }, "buy", coins)).toEqual({
      tone: "warn",
      headline: `We could not see what happened. Check ${TERMS.history} before you try again.`,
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

  it("says a failure plainly, in its own words, never the venue's sentence", () => {
    expect(resultView({ error: { kind: "order_entry_closed", message: "order entry is closed" } }, "sell", coins)).toEqual({
      tone: "bad",
      headline: "That did not work. Nothing was sold.",
      detail: "New orders are paused for now. Your trade was not placed. Try again later.",
    });
    expect(plainReason({ kind: "bad_nonce", message: "the nonce must be greater than 12" })).toBe("Another tab sent an order at the same time. Try again.");
    expect(plainReason({ kind: "rejected", message: "Your trading balance does not cover this order." })).toMatch(/check.*balance/i);
    // The reviewed adapter preserves names. Missing names cannot justify device changes.
    expect(plainReason({ kind: "rejected", message: "Your trading key's permission has expired." })).toBe(T.why.other);
    expect(plainReason({ kind: "rejected", message: "This trading key is not registered for your account." })).toBe(T.why.other);
    expect(plainReason({ kind: "rejected", message: "The order would take your trading key over its daily limit." })).toBe(T.why.other);
    expect(plainReason({ kind: "rejected", message: "Your trading key may not trade this market." })).toBe(T.why.other);
  });

  it("every sentence it builds passes the copy checks", () => {
    for (const outcome of ["all", "part", "none", "unknown"] as const) {
      for (const side of ["buy", "sell"] as const) {
        const v = resultView({ ...summary, outcome }, side, coins);
        expect(copyProblems(v.headline)).toEqual([]);
        if (v.detail) expect(copyProblems(v.detail)).toEqual([]);
      }
    }
  });
});
