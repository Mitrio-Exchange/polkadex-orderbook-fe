import { sameAccount } from "@/venue/codec";
import { VenueError } from "@/venue/errors";
import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";

// This is the review's freshness limit, not a transaction expiry or a fee cap.
export const REMOVAL_FEE_MAX_AGE_MS = 60_000;
export type RemovalFeeQuote = {
  main: string; proxy: string; genesisHash: string; venueId: number; callHex: string;
  specVersion: string; transactionVersion: string; fee: string; symbol: string; decimals: number;
  tokenSource: "node" | "settings"; quotedAt: number;
};
export const removalFeeError = (message: string): never => {
  throw new VenueError({ kind: "invalid", reason: "removal_fee_review", message });
};
export const removalFeeFresh = (quote: RemovalFeeQuote | undefined, now = Date.now()): boolean =>
  !!quote && Number.isSafeInteger(quote.quotedAt) && quote.quotedAt >= 0 &&
  now >= quote.quotedAt && now - quote.quotedAt < REMOVAL_FEE_MAX_AGE_MS;

const amount = (s: unknown): s is string => typeof s === "string" && /^(0|[1-9][0-9]*)$/.test(s) && s.length <= 39 && BigInt(s) < 2n ** 128n;
export const assertRemovalFeeReview = (review: RemovalFeeQuote, current: RemovalFeeQuote, now = Date.now()): void => {
  if (!removalFeeFresh(review, now) || !removalFeeFresh(current, now)) return removalFeeError(T.feeExpired);
  let matches = false;
  try {
    matches = sameAccount(review.main, current.main) && sameAccount(review.proxy, current.proxy) &&
      review.genesisHash.toLowerCase() === current.genesisHash.toLowerCase() && review.venueId === current.venueId &&
      review.callHex.toLowerCase() === current.callHex.toLowerCase() &&
      review.specVersion === current.specVersion && review.transactionVersion === current.transactionVersion &&
      review.symbol === current.symbol && review.decimals === current.decimals &&
      amount(review.fee) && amount(current.fee) && BigInt(current.fee) <= BigInt(review.fee);
  } catch { /* A malformed or missing review cannot authorize signing. */ }
  if (!matches) removalFeeError(T.feeChanged);
};
