import type { Market } from "@orderbook/core/utils/orderbookService/types";
import type { VenueConfig } from "@/venue/config";
import { normaliseTypedAmount } from "@/lib/amount/typedAmount";
import { exactFundingAmount } from "@/lib/wallet/fundingDraft";
import type { SimpleDraft } from "./draft";

export type DraftVenue = Pick<VenueConfig, "genesisHash" | "pallet" | "venueId">;
type DraftAsset = Pick<Market["baseAsset"], "id" | "decimal">;
export type DraftMarket = { id: string; baseAsset: DraftAsset; quoteAsset: DraftAsset };
export const MAX_DRAFT_FILE_BYTES = 4096;
const FORMAT = "orderbook-simple-draft-v1";

export function makeWalletDraftFile(venue: DraftVenue, market: DraftMarket, draft: SimpleDraft) {
  const pay = draft.side === "buy" ? market.quoteAsset : market.baseAsset;
  const amount = normaliseTypedAmount(draft.typed);
  if (!amount || !exactFundingAmount(amount, pay.decimal)) return null;
  return {
    format: FORMAT, genesisHash: venue.genesisHash, venueId: venue.venueId, pallet: venue.pallet,
    marketId: market.id, baseId: market.baseAsset.id, quoteId: market.quoteAsset.id,
    payId: pay.id, payDecimals: pay.decimal, side: draft.side, amount,
  };
}

type FileResult = { kind: "ready"; draft: SimpleDraft } | { kind: "invalid" | "wrongMarket" | "wrongVenue" };

export function readWalletDraftFile(text: string, venue: DraftVenue, market: DraftMarket): FileResult {
  if (text.length > MAX_DRAFT_FILE_BYTES) return { kind: "invalid" };
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return { kind: "invalid" }; }
  if (!parsed || typeof parsed !== "object") return { kind: "invalid" };
  const f = parsed as Record<string, unknown>;
  if (f.format !== FORMAT || (f.side !== "buy" && f.side !== "sell") || typeof f.amount !== "string") {
    return { kind: "invalid" };
  }
  if (f.genesisHash !== venue.genesisHash || f.venueId !== venue.venueId || f.pallet !== venue.pallet) {
    return { kind: "wrongVenue" };
  }
  const pay = f.side === "buy" ? market.quoteAsset : market.baseAsset;
  if (f.marketId !== market.id || f.baseId !== market.baseAsset.id || f.quoteId !== market.quoteAsset.id ||
      f.payId !== pay.id || f.payDecimals !== pay.decimal) return { kind: "wrongMarket" };
  if (!exactFundingAmount(f.amount, pay.decimal)) return { kind: "invalid" };
  return { kind: "ready", draft: { side: f.side, typed: f.amount } };
}
