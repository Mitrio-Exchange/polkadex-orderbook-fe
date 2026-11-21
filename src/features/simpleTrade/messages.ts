/**
 * What the Simple view says for each quote and each result (docs/UX.md 2.2).
 *
 * Pure: the words come from the copy deck, the numbers from lib/trade, and the
 * screen only places them. Tested in messages.test.ts without a renderer.
 */
import { SIMPLE_TRADE as T } from "@/copy/simpleTrade";
import { definiteOrderFailure } from "@/venue/errors";
import { plainReason, type TradeFailure } from "@/lib/trade/orderFailure";
import { amountText } from "@/lib/trade/display";
import BigNumber from "bignumber.js";
import type { Quote } from "@/lib/trade/simpleQuote";
import type { FillSummary } from "@orderbook/core/utils/orderbookService/venue/mapping";

export type Coins = { base: string; quote: string; basePlaces: number; quotePlaces: number };

/** The line under the amount field: a problem (blocks the button) or a note (does not). */
export type FieldLine = { text: string; blocks: boolean } | null;

export const fieldLine = (q: Quote, side: "buy" | "sell", c: Coins): FieldLine => {
  const payCoin = side === "buy" ? c.quote : c.base;
  const payPlaces = side === "buy" ? c.quotePlaces : c.basePlaces;
  switch (q.kind) {
    case "empty":
      return null;
    case "invalid":
      return { text: T.typeANumber, blocks: true };
    case "loading":
      return { text: T.gettingPrices, blocks: true };
    case "no-liquidity":
      return { text: side === "buy" ? T.nobodySelling(c.base) : T.nobodyBuying(c.base), blocks: true };
    case "too-thin":
      return { text: side === "buy" ? T.tooThinBuy(c.base) : T.tooThinSell(c.base), blocks: true };
    case "over-balance": {
      const max = amountText(q.max, payPlaces, "down");
      return { text: side === "buy" ? T.spendUpTo(max, payCoin) : T.sellUpTo(max, payCoin), blocks: true };
    }
    case "below-min":
      return side === "buy"
        ? { text: T.smallestBuy(amountText(q.min, c.quotePlaces, "up"), c.quote), blocks: true }
        : { text: T.smallestSale(amountText(q.min, c.basePlaces, "up"), c.base), blocks: true };
    case "below-lot":
      return { text: T.smallestSale(amountText(q.lot, c.basePlaces, "up"), c.base), blocks: true };
    case "ok":
      if (q.fillable !== null) {
        return side === "buy"
          ? { text: T.canBuyOnly(amountText(q.fillable, c.quotePlaces, "down"), c.quote), blocks: false }
          : { text: T.canSellOnly(amountText(q.fillable, c.basePlaces, "down"), c.base), blocks: false };
      }
      if (q.dust !== null) return { text: T.crumb(amountText(q.dust, c.basePlaces, "nearest"), c.base), blocks: false };
      return null;
  }
};

/** The main button's words for a quote that can be sent. */
export const actionLabel = (q: Extract<Quote, { kind: "ok" }>, side: "buy" | "sell", c: Coins): string => {
  if (q.fillable !== null) {
    return side === "buy"
      ? T.buyThatMuch(amountText(q.fillable, c.quotePlaces, "down"), c.quote)
      : T.sellThatMuch(amountText(q.fillable, c.basePlaces, "down"), c.base);
  }
  return side === "buy" ? T.buyButton(c.base) : T.sellButton(c.base);
};

/** The three review lines and the small line under the button. */
export const reviewLines = (q: Extract<Quote, { kind: "ok" }>, side: "buy" | "sell", c: Coins) => {
  const getCoin = side === "buy" ? c.base : c.quote;
  const getPlaces = side === "buy" ? c.basePlaces : c.quotePlaces;
  const pay =
    side === "buy"
      ? `${T.about(amountText(q.pay, c.quotePlaces, "nearest"), c.quote)}`
      : `${amountText(q.pay, c.basePlaces, "nearest")} ${c.base}`;
  return {
    title: side === "buy" ? T.reviewBuy(c.base) : T.reviewSell(c.base),
    payLabel: side === "buy" ? T.youPay : T.youSell,
    pay,
    get: T.about(amountText(q.get, getPlaces, "down"), getCoin),
    fee: q.fee === null ? null : T.about(amountText(q.fee, getPlaces, "up"), getCoin),
    cap: side === "buy" ? T.neverMore(amountText(q.payMax, c.quotePlaces, "up"), c.quote) : null,
  };
};

export { plainReason, type TradeFailure };

export type ResultView = { tone: "good" | "warn" | "bad"; headline: string; detail: string | null };
export type TradeResult = FillSummary | { error: TradeFailure };

// Only known refusals or local validation establish that the order was not accepted.
// Unknown kinds and transport/proxy failures must never become a claim that nothing traded.
export const uncertainResult = (r: TradeResult): boolean =>
  "error" in r ? !definiteOrderFailure(r.error.kind) : r.outcome === "unknown";

export const resultView = (r: TradeResult, side: "buy" | "sell", c: Coins): ResultView => {
  if (uncertainResult(r)) return { tone: "warn", headline: T.unknownResult, detail: null };
  if ("error" in r) {
    return { tone: "bad", headline: side === "buy" ? T.failedBuy : T.failedSell, detail: plainReason(r.error) };
  }
  // What the user ends up with is after the fee, which comes out of what they received.
  const baseNet = r.feeIn === "base" ? new BigNumber(r.base).minus(r.fee).toFixed() : r.base;
  const quoteNet = r.feeIn === "quote" ? new BigNumber(r.quote).minus(r.fee).toFixed() : r.quote;
  const base = amountText(side === "buy" ? baseNet : r.base, c.basePlaces, side === "buy" ? "down" : "nearest");
  const quote = amountText(side === "buy" ? r.quote : quoteNet, c.quotePlaces, side === "buy" ? "nearest" : "down");
  if (r.outcome === "none") {
    return { tone: "warn", headline: side === "buy" ? T.noneBought(c.quote) : T.noneSold(c.base), detail: null };
  }
  const headline = side === "buy" ? T.bought(base, c.base, quote, c.quote) : T.sold(base, c.base, quote, c.quote);
  if (r.outcome === "part") {
    return { tone: "good", headline, detail: side === "buy" ? T.stoppedBuy(c.quote) : T.stoppedSell(c.base) };
  }
  return { tone: "good", headline, detail: null };
};
