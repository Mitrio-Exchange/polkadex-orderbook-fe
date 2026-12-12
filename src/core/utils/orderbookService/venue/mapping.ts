// The venue's markets, trades, orders and balances in the app's own types (../types.ts), from the
// gateway's wire forms (src/venue/wire.ts). Import-free apart from types.
import type {
  Balance as WireBalance,
  HistoryOrder,
  Level,
  Market as WireMarket,
  RestingOrder,
  Ticker as WireTicker,
  Trade as WireTrade,
  WriteReply,
} from "@/venue/wire";

import { tradeId } from "@/lib/indexer/tradeId";

import type { Asset, Balance, Market, Order, OrderSide, OrderStatus, PublicTrade, Ticker, Trade } from "../types";
import { lotsText, priceText, unitsText, type Scale } from "./units";

// A market's terms in integers, kept beside the app's Market to convert both ways.
export type Terms = Scale & { venueId: string; minNotional: bigint; enabled: boolean };

// api.md §2: a market is `<base>_<quote>`; the app's ids join the same asset ids with "-", the form
// lib/orders/cancellable splits. Neither asset form contains either separator.
export const appMarketId = (venueId: string): string => venueId.replace("_", "-");
export const venueMarketId = (appId: string): string => appId.replace("-", "_");

const sideOf = (side: "buy" | "sell"): OrderSide => (side === "buy" ? "Bid" : "Ask");
const places = (text: string): number => (text.split(".")[1] ?? "").length;

// The venue reports no average price and no fee per order: NaN, never a made-up 0, since an unknown
// is never rendered as a value.
const UNKNOWN = Number.NaN;

// api.md §8: tick and lot in integers become the price step and size step a person reads.
export const toMarket = (w: WireMarket, base: Asset, quote: Asset): { market: Market; terms: Terms } => {
  const terms: Terms = {
    venueId: w.id,
    lot: BigInt(w.lot),
    tick: BigInt(w.tick),
    minNotional: BigInt(w.min_notional),
    baseDecimals: base.decimal,
    quoteDecimals: quote.decimal,
    enabled: w.enabled,
  };
  const tick = priceText(terms.tick, terms);
  const lot = lotsText(1n, terms);
  return {
    terms,
    market: {
      id: appMarketId(w.id),
      name: `${base.ticker}/${quote.ticker}`,
      baseAsset: base,
      quoteAsset: quote,
      minPrice: Number(tick),
      minQty: Number(lot),
      minVolume: Number(unitsText(terms.minNotional, quote.decimal)),
      // The venue caps no order's size.
      maxVolume: Number.POSITIVE_INFINITY,
      basePrecision: places(lot),
      quotePrecision: places(tick),
      price_tick_size: Number(tick),
      qty_step_size: Number(lot),
      minNotionalText: unitsText(terms.minNotional, quote.decimal),
      orderTerms: { lot: terms.lot.toString(), tick: terms.tick.toString(), minNotional: terms.minNotional.toString() },
      makerFeeBps: w.maker_fee_bps,
      takerFeeBps: w.taker_fee_bps,
    },
  };
};

// api.md §8: lots at a price per lot, as [price, size] text in whole tokens, the book cache's form.
export const toLevels = (levels: Level[], t: Terms): string[][] =>
  levels.map((level) => [priceText(level.price, t), lotsText(level.lots, t)]);

export const toPublicTrade = (w: WireTrade, t: Terms): PublicTrade => {
  const price = priceText(w.price, t);
  const qty = lotsText(w.lots, t);
  return {
    priceText: price,
    qtyText: qty,
    price: Number(price),
    qty: Number(qty),
    isReverted: false,
    timestamp: new Date(w.ts_ms),
  };
};

// api.md §8: the maker's fee is in what the maker received and the taker's in what the taker did.
export const toUserTrade = (w: WireTrade, t: Terms, market: Market, main: string): Trade => {
  const maker = w.maker === main;
  const mine = maker ? w.maker_side : w.maker_side === "buy" ? "sell" : "buy";
  const buying = mine === "buy";
  const decimals = buying ? t.baseDecimals : t.quoteDecimals;
  const coin = (buying ? market.baseAsset : market.quoteAsset)?.ticker;
  const grossUnits = BigInt(buying ? w.base_amount : w.quote_amount);
  const feeUnits = BigInt(maker ? w.maker_fee : w.taker_fee);
  const price = priceText(w.price, t);
  const fee = unitsText(feeUnits, decimals);
  return {
    market,
    // The indexer builds its VenueTrade id the same way, so History can merge the two.
    tradeId: tradeId(w.seq, w.maker_order_id, w.taker_order_id),
    execution: { role: maker ? "maker" : "taker", price: w.price, lots: w.lots },
    price: Number(price),
    priceText: price,
    qty: Number(lotsText(w.lots, t)),
    isReverted: false,
    fee: Number(fee),
    received: coin && maker !== (w.taker === main) ? {
      coin,
      gross: unitsText(grossUnits, decimals),
      fee,
      net: feeUnits <= grossUnits ? unitsText(grossUnits - feeUnits, decimals) : null,
    } : undefined,
    timestamp: new Date(w.ts_ms),
    side: sideOf(mine),
    base_qty: unitsText(w.base_amount, t.baseDecimals),
    quote_qty: unitsText(w.quote_amount, t.quoteDecimals),
  };
};

// api.md §12: bid, ask and the last fill only; the venue keeps no 24 hour figures, so they are unknown.
export const toTicker = (w: WireTicker, t: Terms): Ticker => {
  const closeText = w.last_price === null ? null : priceText(w.last_price, t);
  const last = closeText === null ? null : Number(closeText);
  return {
    market: appMarketId(t.venueId),
    open: null,
    close: last,
    closeText,
    high: null,
    low: null,
    baseVolume: null,
    quoteVolume: null,
    currentPrice: last,
  };
};

// api.md §9: the order as the book holds it, sized from its history row when the page carries one.
export const toOpenOrder = (
  o: RestingOrder,
  h: HistoryOrder | undefined,
  t: Terms,
  market: Market,
  tradeAddress: string
): Order => {
  const remaining = BigInt(o.remaining_lots) * t.lot;
  const quantity = h ? BigInt(h.qty) : remaining;
  const price = priceText(o.price, t);
  return {
    tradeAddress,
    orderId: String(o.order_id),
    price: Number(price),
    priceText: price,
    averagePrice: UNKNOWN,
    type: "LIMIT",
    status: "OPEN",
    isReverted: false,
    fee: UNKNOWN,
    timestamp: new Date(h ? h.ts_ms : Number.NaN),
    market,
    side: sideOf(o.side),
    quantity: unitsText(quantity, t.baseDecimals),
    filledQuantity: unitsText(quantity - remaining, t.baseDecimals),
    remainingQuantity: unitsText(remaining, t.baseDecimals),
  };
};

// api.md §6: closed is a remainder, a cancel, a self-trade or an expiry; filled first, it was a fill.
const statusOf = (h: HistoryOrder): OrderStatus =>
  h.outcome === "resting"
    ? "OPEN"
    : h.outcome === "filled"
      ? "CLOSED"
      : h.outcome === "rejected"
        ? "REJECTED"
        : BigInt(h.filled_lots) > 0n
          ? "CLOSED"
          : "CANCELLED";

export const toPastOrder = (h: HistoryOrder, t: Terms, market: Market, tradeAddress: string): Order => {
  const price = h.price === null ? null : priceText(h.price, t);
  return {
    tradeAddress,
    orderId: String(h.order_id),
    // A market order carries no price.
    price: price === null ? UNKNOWN : Number(price),
    priceText: price,
    averagePrice: UNKNOWN,
    type: h.price === null ? "MARKET" : "LIMIT",
    status: statusOf(h),
    isReverted: false,
    fee: UNKNOWN,
    timestamp: new Date(h.ts_ms),
    market,
    side: sideOf(h.side),
    quantity: unitsText(h.qty, t.baseDecimals),
    filledQuantity: lotsText(h.filled_lots, t),
  };
};

// The lots each order traded in an account's recent fills, as maker or as taker.
export const lotsByOrder = (fills: WireTrade[]): Map<number, bigint> => {
  const lots = new Map<number, bigint>();
  for (const f of fills) {
    for (const id of [f.maker_order_id, f.taker_order_id]) lots.set(id, (lots.get(id) ?? 0n) + BigInt(f.lots));
  }
  return lots;
};

// api.md §9: a history row says what became of an order at the entry that carried it, and where
// it disagrees with the resting orders they are right. An order that rested at entry and rests
// no longer has left the book since: its fills say whether it filled or was closed.
export const currentOrder = (
  h: HistoryOrder,
  resting: RestingOrder | undefined,
  traded: bigint | undefined,
  t: Terms
): HistoryOrder => {
  const lots = BigInt(h.qty) / t.lot;
  if (resting) return { ...h, outcome: "resting", filled_lots: String(lots - BigInt(resting.remaining_lots)) };
  if (h.outcome !== "resting") return h;
  const atEntry = BigInt(h.filled_lots);
  const filled = traded !== undefined && traded > atEntry ? traded : atEntry;
  return { ...h, outcome: filled >= lots ? "filled" : "closed", filled_lots: String(filled) };
};

export const toBalance = (b: WireBalance, asset: Asset): Balance => ({
  asset,
  free: Number(unitsText(b.free, asset.decimal)),
  reserved: Number(unitsText(b.reserved, asset.decimal)),
  freeText: unitsText(b.free, asset.decimal),
  reservedText: unitsText(b.reserved, asset.decimal),
});

// What an order did at the moment it was placed, from the write's own reply (api.md section 5.1):
// the result screen is built from this, never from a read afterwards (UX learnings 4.2).
export type FillSummary = {
  /** The order's id: the seq of the entry that accepted it, or null if it was not accepted. */
  orderId: number | null;
  /** Base coin that changed hands, whole tokens. */
  base: string;
  /** Quote coin that changed hands, whole tokens. */
  quote: string;
  /** The placer's fee, in the coin they received, whole tokens. */
  fee: string;
  feeIn: "base" | "quote";
  /** Base coins left on the book in this reply, not a live order-status read. */
  restingBase?: string;
  /**
   * all: filled in full; part: some filled, the rest did not; none: nothing filled; resting: on the
   * book; unknown: logged, but the reply did not say which order it was, so what it did is not known
   * (never shown as "nothing happened", P5).
   */
  outcome: "all" | "part" | "none" | "resting" | "unknown";
};

export const fillSummary = (reply: WriteReply, t: Terms, side: "buy" | "sell"): FillSummary => {
  let orderId: number | null = null;
  let ordered = 0n;
  let resting: string | undefined;
  for (const e of reply.outcome) {
    if ("accepted" in e) {
      orderId = e.accepted;
      ordered = BigInt(e.lots);
    }
  }
  let lots = 0n;
  let base = 0n;
  let quote = 0n;
  let fee = 0n;
  for (const e of reply.outcome) {
    if ("resting" in e && e.resting === orderId) resting = lotsText(BigInt(e.remaining_lots), t);
    if (!("filled" in e) || orderId === null) continue;
    const f = e.filled;
    // The placer is the taker of every fill its own entry made; as maker it rested earlier.
    if (f.taker_order_id !== orderId) continue;
    lots += BigInt(f.lots);
    base += BigInt(f.base_amount);
    quote += BigInt(f.quote_amount);
    fee += BigInt(f.taker_fee);
  }
  const outcome: FillSummary["outcome"] = orderId === null
    ? "unknown"
    : resting
    ? "resting"
    : lots === 0n
      ? "none"
      : ordered > 0n && lots < ordered
        ? "part"
        : "all";
  const feeIn = side === "buy" ? "base" : "quote";
  return {
    orderId,
    base: unitsText(base, t.baseDecimals),
    quote: unitsText(quote, t.quoteDecimals),
    fee: unitsText(fee, feeIn === "base" ? t.baseDecimals : t.quoteDecimals),
    feeIn,
    outcome,
    ...(resting === undefined ? {} : { restingBase: resting }),
  };
};
