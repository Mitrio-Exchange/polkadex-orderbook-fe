/**
 * Saying how much of an order actually filled.
 *
 * THE BUG THIS FIXES, reported 1 September 2026 with a full balance
 * reconciliation attached.
 *
 * A tester rested a Sell for 3 PDEX @ 0.52, then filled 2.5 of it. The leftover
 * 0.5 PDEX was worth 0.26 USDT, below the exchange's ~1 USDT minimum, so the
 * engine force-cancelled the remainder and credited it back. Reasonable
 * behaviour. What the app said about it was not:
 *
 *     Limit Sell Order Filled
 *     Filled exchange limit sell order for 3 PDEX by using USDT.
 *
 * Trade History - the authoritative record - showed 2.5 PDEX on both sides, and
 * a before/after reconciliation put the total PDEX conserved to within a
 * trading fee. Nothing was lost. The notification simply reported the wrong
 * number, and no message anywhere said the remaining 0.5 had been cancelled.
 *
 * THE CAUSE, and it is one word
 * `NOTIFICATIONS.filledOrder` and `partialFilledOrder` both interpolated
 * `order.quantity` - the size the order was PLACED at - instead of
 * `order.filledQuantity`, the size that actually traded. For an order that
 * fills completely those are equal, which is why this survived: every ordinary
 * fill looks correct, and only a partial with a cancelled remainder exposes it.
 *
 * WHY THIS IS MAJOR RATHER THAN COSMETIC
 * A trader reading the toast rather than reconciling Trade History believes
 * they sold 3 PDEX when they sold 2.5. The number is not approximate, it is
 * wrong, and it is wrong in the direction of overstating execution.
 *
 * Pure, so every shape is testable without a websocket.
 *
 * UNKNOWN IS NOT ZERO (review of sprint 1). A missing or unparseable quantity
 * used to read as 0, so a fill with no amount said "Filled 0 PDEX". Amounts are
 * now `null` when unknown,
 * and the sentence says what is not known rather than inventing a number.
 */

import BigNumber from "bignumber.js";
import { FILL_REPORT } from "@/copy/fillReport";
import { TRADE_NOTICES } from "@/copy/tradeNotices";
import { TERMS } from "@/copy/terms";

export type FillLike = {
  quantity?: string | number | null;
  filledQuantity?: string | number | null;
};

/** Venue amounts arrive as decimal strings. Older callers also supply numeric quantities. */
export function fillQuantity(value: unknown): BigNumber | null {
  if (typeof value === "number") {
    return value >= 0 && value <= Number.MAX_SAFE_INTEGER ? new BigNumber(value) : null;
  }
  if (typeof value !== "string") return null;
  const text = value.trim();
  return /^\d+(?:\.\d+)?$/.test(text) ? new BigNumber(text) : null;
}

export const formatQty = (value: unknown): string | null => fillQuantity(value)?.toFixed() ?? null;

export function fillAmounts(order: FillLike | null | undefined) {
  const traded = fillQuantity(order?.filledQuantity);
  const total = fillQuantity(order?.quantity);
  const filled = traded?.toFixed() ?? null;
  const ordered = total?.toFixed() ?? null;
  // Mismatched units or a missing total cannot establish how much remains.
  if (!traded || !total || total.isZero() || traded.gt(total)) {
    return { filled, ordered, remainder: null, complete: null };
  }
  const remainder = total.minus(traded);
  return { filled, ordered, remainder: remainder.toFixed(), complete: remainder.isZero() };
}

export function describeFill({ order, baseTicker, quoteTicker, closed }: {
  order: FillLike | null | undefined;
  baseTicker: string;
  quoteTicker: string;
  closed: boolean;
}): string {
  const { filled, ordered, remainder, complete } = fillAmounts(order);
  if (filled === null) return FILL_REPORT.amountUnknown(baseTicker);
  if (complete !== false || ordered === null || remainder === null) {
    return FILL_REPORT.traded(filled, baseTicker, quoteTicker);
  }
  const head = FILL_REPORT.partial(filled, ordered, baseTicker, quoteTicker);
  const tail = closed ? FILL_REPORT.cancelled : FILL_REPORT.waiting;
  return head + " " + tail(remainder, baseTicker);
}

export function fillTitle({ order, tradeLabel }: {
  order: FillLike | null | undefined;
  tradeLabel: string;
}): string {
  const { complete } = fillAmounts(order);
  const result = complete === null ? FILL_REPORT.update : complete ? TERMS.done : TERMS.partDone;
  return TRADE_NOTICES.title(tradeLabel, result);
}
