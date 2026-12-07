import type { Market } from "@orderbook/core/utils/orderbookService";
import { canonicalAmountText } from "@/lib/amount/amountFormat";
import { advancedSizing } from "./advancedSizing";
import { draftTotal } from "./priceDraft";
import { priceMarketKey } from "./pricedOrder";
import { requestOptions } from "./orderOptions";
import type { AdvancedDraft } from "./draft";

export const REVIEW_MAX_AGE_MS = 60_000;
type Book = { asks: string[][]; bids: string[][] };

export const reviewMarketKey = (market: Market) =>
  JSON.stringify([priceMarketKey(market), market.makerFeeBps, market.takerFeeBps]);

export function captureOrder(market: Market, draft: AdvancedDraft, book: Book | null, now: number) {
  const limit = draft.type === "LIMIT";
  const amount = canonicalAmountText(draft.amount), price = limit ? canonicalAmountText(draft.price) : "0";
  if (!amount || !price || !/[1-9]/.test(amount) || (limit && !/[1-9]/.test(price))) return null;
  const sizing = advancedSizing(market, draft, null, book);
  const total = limit ? draftTotal(price, amount) : sizing.total;
  if (total === null) return null;
  const options = limit ? requestOptions(draft, now) : undefined;
  const order = { symbol: [market.baseAsset.id, market.quoteAsset.id], side: draft.side, amount, price, orderType: draft.type,
    market: { ...market, baseAsset: { ...market.baseAsset }, quoteAsset: { ...market.quoteAsset },
      orderTerms: market.orderTerms && { ...market.orderTerms } }, ...options };
  const marketKey = reviewMarketKey(market);
  // Compare the duration choice. The actual timestamp belongs to the first review only.
  const key = JSON.stringify([marketKey, draft.type, draft.side, amount, price, options?.tif, options?.postOnly,
    limit ? draft.expiry ?? "never" : null, total, sizing.makerFee, sizing.takerFee]);
  return { order, marketKey, key, createdAt: now, total, makerFee: sizing.makerFee, takerFee: sizing.takerFee };
}
export type AdvancedReview = NonNullable<ReturnType<typeof captureOrder>>;
export function reviewMatches(review: AdvancedReview, current: AdvancedReview | null, now: number) {
  return current?.key === review.key && now >= review.createdAt && now - review.createdAt < REVIEW_MAX_AGE_MS;
}
