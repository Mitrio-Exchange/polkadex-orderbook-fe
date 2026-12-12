import BigNumber from "bignumber.js";
import { HISTORY as H } from "@/copy/history";
import { canonicalAmountText } from "@/lib/amount/amountFormat";
import { balanceText } from "@/lib/wallet/exactCapacity";
import { fillAmounts, type FillLike } from "@orderbook/core/helpers/fillReport";
import { numberText } from "@orderbook/core/utils/orderbookService/venue/units";
import { UNKNOWN_FIGURE } from "./tickerDisplay";

export const tradeSide = (side: unknown) => side === "Bid" ? H.buy : side === "Ask" ? H.sell : null;

export function historyPrice(row: { priceText?: string | null; price: number }) {
  return row.priceText === undefined ? numberText(row.price) : canonicalAmountText(row.priceText);
}

// Only older rows without a reported remainder need subtraction. A bad report stays unknown.
export function remainingAmount(order: FillLike & { remainingQuantity?: string }) {
  return order.remainingQuantity === undefined ? fillAmounts(order).remainder : balanceText(order.remainingQuantity);
}

export function displayHistoryDecimal(value: string | null, places?: number): string {
  if (value === null) return UNKNOWN_FIGURE;
  const decimal = new BigNumber(value);
  const minimum = places !== undefined && Number.isInteger(places) && places >= 0 && places <= 38 ? places : 0;
  return decimal.toFormat(Math.max(minimum, decimal.decimalPlaces() ?? 0));
}
