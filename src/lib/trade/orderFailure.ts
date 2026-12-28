/**
 * Why an order was not placed, in the copy deck's words (docs/UX.md 6): plainReason for the Simple
 * view, orderFailureText for the Advanced form. The venue's own sentence is never shown.
 *
 * Pure: tested in orderFailure.test.ts and features/simpleTrade/messages.test.ts without a renderer.
 */
import { ADVANCED_ORDER } from "@/copy/advancedOrder";
import { DEVICE_TRADE } from "@/copy/deviceTrade";
import { ORDER_READINESS } from "@/copy/orderReadiness";
import { ORDER_RECOVERY as R } from "@/copy/orderRecovery";
import { SIMPLE_TRADE as T } from "@/copy/simpleTrade";
import { failureOf } from "@orderbook/core/utils/orderbookService/venue/service";
import { ORDER_OPTIONS } from "@/copy/orderOptions";
import { definiteOrderFailure } from "@/venue/errors";

import { deviceFailureProblem } from "./deviceProblem";

export type TradeFailure = { kind: string; message: string; reason?: string | null; status?: number | null };

const has = (map: object, key: string | null | undefined): key is string =>
  typeof key === "string" && Object.prototype.hasOwnProperty.call(map, key);

const CORE_WORDS: Record<string, keyof typeof T.why> = {
  InsufficientFunds: "insufficientFunds", BelowMinNotional: "tooSmall",
  ZeroPrice: "zeroPrice", PriceNotOnTick: "priceStep", ZeroQty: "zeroAmount", QtyNotOnLot: "amountStep",
  AlreadyExpired: "expired", VenueHalted: "halted", MarketDisabled: "marketClosed", UnknownMarket: "marketClosed",
};

/** Why a venue call failed, in the copy deck's words; the venue's own sentence is never shown. */
export const plainReason = (f: TradeFailure): string => {
  if (!definiteOrderFailure(f.kind)) return T.unknownResult;
  if (f.kind === "invalid" && f.reason === "order_preflight_unavailable") return ORDER_READINESS.notSent;
  if (f.kind === "invalid" && f.reason === "order_preflight_paused") return ORDER_READINESS.notSentPaused;
  if (f.kind === "invalid" && f.reason === "order_preflight_stopped") return ORDER_READINESS.notSentStopped;
  if (f.kind === "invalid" && f.reason === "order_preflight_halted") return ORDER_READINESS.notSentHalted;
  if (f.reason === "order_coordination") return R.noLocks;
  if (f.reason === "order_storage") return f.kind === "config" ? R.readFailed : R.storage;
  const device = deviceFailureProblem(f);
  if (device) return DEVICE_TRADE.reason[device];
  const W = T.why;
  if (f.kind === "rejected" && f.reason) {
    const key = has(CORE_WORDS, f.reason) ? CORE_WORDS[f.reason] : "other";
    return W[key];
  }
  switch (f.kind) {
    case "order_entry_closed":
    case "entry_budget_reached":
      return W.paused;
    case "awaiting_recovery":
      return W.recovering;
    case "venue_stopped":
      return W.stopped;
    case "bad_nonce":
    case "conflict":
      return W.busy;
    case "too_many_open_orders":
      return W.tooMany;
    case "rate_limited":
      return W.slowDown;
    case "rejected":
      // The core's reason arrives as rejectionText's sentence (src/venue/errors.ts REJECTIONS).
      if (/does not cover/.test(f.message)) return W.insufficientFunds;
      if (/below this market's minimum/.test(f.message)) return W.tooSmall;
      if (/halted/.test(f.message)) return W.stopped;
      if (/not trading|does not list/.test(f.message)) return W.marketClosed;
      // Never guess a device remedy from prose when the refusal name is absent.
      return W.other;
    default:
      return W.other;
  }
};

const REFUSED: Record<string, string> = ADVANCED_ORDER.refused;

/**
 * The Advanced form's words for an order that was not placed. What is not a venue error, or does
 * not prove the order was refused, may have reached the book: it is said as the Simple view says
 * an unknown result, never "try again" and never its own text. The order service's own checks
 * (lot, tick) are worded for traders already. A verdict the core logged is said from the deck where
 * the Simple words would not be true here, and every other refusal as the Simple view says it.
 */
export const orderFailureText = (e: unknown): string => {
  const failure = failureOf(e);
  if (!definiteOrderFailure(failure.kind)) return T.unknownResult;
  if (failure.kind === "invalid" && failure.reason === "order_review_changed") return ORDER_OPTIONS.checkAgain;
  if (failure.kind === "invalid" && failure.reason === "order_form_input") return failure.message;
  if (failure.kind === "rejected" && has(REFUSED, failure.reason)) return REFUSED[failure.reason];
  return plainReason(failure);
};
