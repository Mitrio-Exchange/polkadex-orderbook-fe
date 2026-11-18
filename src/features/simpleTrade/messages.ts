/**
 * What the Simple view says for each quote and each result (docs/UX.md 2.2).
 *
 * Pure: the words come from the copy deck, the numbers from lib/trade, and the
 * screen only places them. Tested in messages.test.ts without a renderer.
 */
import { SIMPLE_TRADE as T } from "@/copy/simpleTrade";
import { DEVICE_TRADE } from "@/copy/deviceTrade";
import { deviceFailureProblem } from "@/lib/trade/deviceProblem";
import { ORDER_RECOVERY as R } from "@/copy/orderRecovery";
import { ORDER_READINESS } from "@/copy/orderReadiness";
import { VenueError, definiteOrderFailure } from "@/venue/errors";
import { toastTitle } from "@/lib/notify/toastTitle";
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

export type ResultView = { tone: "good" | "warn" | "bad"; headline: string; detail: string | null };
export type TradeFailure = { kind: string; message: string; reason?: string | null; status?: number | null };
export type TradeResult = FillSummary | { error: TradeFailure };

// Only known refusals or local validation establish that the order was not accepted.
// Unknown kinds and transport/proxy failures must never become a claim that nothing traded.
export const uncertainResult = (r: TradeResult): boolean =>
  "error" in r ? !definiteOrderFailure(r.error.kind) : r.outcome === "unknown";

const CORE_WORDS: Record<string, keyof typeof T.why> = {
  InsufficientFunds: "stillUpdating", BelowMinNotional: "tooSmall",
  VenueHalted: "marketClosed", MarketDisabled: "marketClosed", UnknownMarket: "marketClosed",
};

/** Why a venue call failed, in the copy deck's words; the venue's own sentence is never shown. */
export const plainReason = (f: TradeFailure): string => {
  if (f.kind === "invalid" && f.reason === "order_preflight_unavailable") return ORDER_READINESS.notSent;
  if (f.kind === "invalid" && f.reason === "order_preflight_paused") return ORDER_READINESS.notSentPaused;
  if (f.kind === "invalid" && f.reason === "order_preflight_stopped") return ORDER_READINESS.notSentStopped;
  if (f.reason === "order_coordination") return R.noLocks;
  if (f.reason === "order_storage") return f.kind === "config" ? R.readFailed : R.storage;
  const device = deviceFailureProblem(f);
  if (device) return DEVICE_TRADE.reason[device];
  const W = T.why;
  if (f.kind === "rejected" && f.reason) {
    const key = Object.prototype.hasOwnProperty.call(CORE_WORDS, f.reason) ? CORE_WORDS[f.reason] : "other";
    return W[key];
  }
  switch (f.kind) {
    case "order_entry_closed":
    case "entry_budget_reached":
    case "log_failed":
    case "unavailable":
    case "awaiting_recovery":
      return W.paused;
    case "venue_stopped":
      return W.stopped;
    case "bad_nonce":
    case "conflict":
      return W.busy;
    case "too_many_open_orders":
      return W.tooMany;
    case "rate_limited":
      return W.slowDown;
    case "network":
    case "server":
    case "malformed":
      return W.noAnswer;
    case "rejected":
      // The core's reason arrives as rejectionText's sentence (src/venue/errors.ts REJECTIONS).
      if (/does not cover/.test(f.message)) return W.stillUpdating;
      if (/below this market's minimum/.test(f.message)) return W.tooSmall;
      if (/not trading|halted|does not list/.test(f.message)) return W.marketClosed;
      // Never guess a device remedy from prose when the refusal name is absent.
      return W.other;
    default:
      return W.other;
  }
};

/**
 * The Pro form's words for an order that was not placed. Its own checks (lot, tick) and the core's
 * verdict on a logged order are written for traders already; a refusal the gateway named is said
 * as the Simple view says it, never in the gateway's own sentence.
 */
export const orderFailureText = (e: unknown): string => {
  if (!(e instanceof VenueError)) return toastTitle(e);
  if (e.kind === "rejected" || (e.kind === "invalid" && !e.reason)) return e.message;
  return plainReason({ kind: e.kind, message: e.message, reason: e.reason, status: e.status });
};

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
