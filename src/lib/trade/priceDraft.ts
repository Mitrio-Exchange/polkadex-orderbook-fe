import type { AdvancedDraft } from "./draft";
import { parseDecimal, perLotPrice, textUnits, unitsText } from "@orderbook/core/utils/orderbookService/venue/units";

export type PriceDraftMarket = {
  baseAsset: { decimal: number };
  quoteAsset: { decimal: number };
  orderTerms?: { lot: string; tick: string; minNotional: string };
};
export type PriceDraft =
  | { kind: "ready"; draft: AdvancedDraft; pay: string; value: string; left: string }
  | { kind: "small"; minimum: string }
  | { kind: "details" | "amount" | "price" | "step" | "large" };

const MAX = (1n << 128n) - 1n;
const integer = (value: unknown): bigint | null => {
  if (typeof value !== "string" || !/^(0|[1-9]\d{0,38})$/.test(value)) return null;
  const n = BigInt(value); return n <= MAX ? n : null;
};
const decimal = (value: string) => value.length <= 100 ? parseDecimal(value) : null;
const places = (n: number) => Number.isSafeInteger(n) && n >= 0 && n <= 38;

/** Draft-only sizing at the user's price. Fees come from receipts, not the buy budget.
 * Use raw per-lot quote units; display tick/lot floats cannot reconstruct this contract.
 */
export function priceDraft({ side, amount, price, market }: {
  side: "buy" | "sell"; amount: string; price: string; market: PriceDraftMarket;
}): PriceDraft {
  const baseDecimals = market.baseAsset.decimal, quoteDecimals = market.quoteAsset.decimal;
  const lot = integer(market.orderTerms?.lot), tick = integer(market.orderTerms?.tick), min = integer(market.orderTerms?.minNotional);
  if (!places(baseDecimals) || !places(quoteDecimals) || !lot || !tick || min === null) return { kind: "details" };
  const payDecimals = side === "buy" ? quoteDecimals : baseDecimals;
  const a = decimal(amount);
  if (!a || a.digits === 0n || a.scale > payDecimals) return { kind: "amount" };
  const amountUnits = textUnits(amount, payDecimals)!;
  if (amountUnits > MAX) return { kind: "large" };
  const p = decimal(price);
  if (!p || p.digits === 0n || p.scale > 38) return { kind: "price" };
  const perLot = perLotPrice(price, { baseDecimals, quoteDecimals, lot, tick });
  if (perLot === null || perLot % tick !== 0n) return { kind: "step" };
  if (perLot > MAX) return { kind: "large" };
  const lots = side === "buy" ? amountUnits / perLot : amountUnits / lot;
  const qty = lots * lot, value = lots * perLot;
  if (qty > MAX || value > MAX) return { kind: "large" };
  if (lots === 0n || value < min) {
    const needed = (min + perLot - 1n) / perLot;
    const minLots = needed > 0n ? needed : 1n;
    const minimum = minLots * (side === "buy" ? perLot : lot);
    if (minimum > MAX || minLots * lot > MAX) return { kind: "large" };
    return { kind: "small", minimum: unitsText(minimum, payDecimals) };
  }
  const pay = side === "buy" ? value : qty;
  return { kind: "ready", draft: { side: side === "buy" ? "Bid" : "Ask", type: "LIMIT",
    amount: unitsText(qty, baseDecimals), price: unitsText(p.digits, p.scale) },
    pay: unitsText(pay, payDecimals), value: unitsText(value, quoteDecimals), left: unitsText(amountUnits - pay, payDecimals) };
}

/** A display total must not round an exact draft through a JavaScript number. */
export function draftTotal(price: string | null, amount: string | null): string | null {
  const p = price === null ? null : decimal(price), a = amount === null ? null : decimal(amount);
  if (!p || !a || p.scale > 38 || a.scale > 38) return null;
  return unitsText(p.digits * a.digits, p.scale + a.scale);
}
