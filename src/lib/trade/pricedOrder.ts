import type { Market } from "@orderbook/core/utils/orderbookService";
import { parseDecimal } from "@orderbook/core/utils/orderbookService/venue/units";

/** Compare exact unsigned decimals, without rounding a balance up through Number. */
export function pricedFundsProblem(pay: string, available: string | null): "unknown" | "short" | null {
  const amount = parseDecimal(pay), funds = available === null ? null : parseDecimal(available);
  if (!amount || !funds) return "unknown";
  return amount.digits * 10n ** BigInt(funds.scale) > funds.digits * 10n ** BigInt(amount.scale) ? "short" : null;
}

/** Freeze every field that gives the approved amount its meaning. */
export const priceMarketKey = (market: Market | undefined): string => JSON.stringify(market ? [
  market.id, market.baseAsset.id, market.baseAsset.ticker, market.baseAsset.decimal,
  market.quoteAsset.id, market.quoteAsset.ticker, market.quoteAsset.decimal,
  market.orderTerms?.lot, market.orderTerms?.tick, market.orderTerms?.minNotional,
] : null);
