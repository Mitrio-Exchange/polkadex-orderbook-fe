/**
 * The Simple view's buy and sell, worked out from the live book (docs/UX.md 2.1, 2.2).
 *
 * A buyer types how much they want to SPEND, in the quote coin. A seller types how
 * much they want to SELL, in the base coin. This module turns that into a venue
 * order the user can trust: a limit order at a guard price that fills now or
 * cancels the rest (IOC), with a quantity in whole lots, and the numbers the
 * review shows.
 *
 * WHY NOT A VENUE MARKET ORDER
 * A venue market buy is sized in base units and reserves the whole free quote
 * balance (venue api guide section 6). A capped IOC limit order never pays more
 * than its price times its quantity, so the amount on the button is a real cap.
 *
 * THE SMALLEST ORDER
 * A market's min_notional is checked against price x quantity. At the guard
 * price that means a smallest quantity of ceil(min / guard price) lots, so the
 * smallest buy is that quantity times the guard price, a little over the
 * minimum, and that is the number the screen names.
 *
 * THE PROMISE (docs/PRODUCT.md P4)
 * A buy never spends more than the amount typed. So the quantity is sized at the
 * GUARD price, not the current best: quantity x guard price <= spend. At current
 * prices the buy then spends a little less than typed (up to the guard, 1% by
 * default), which the review shows as "You pay about 99.10 USDT". A quote-sized
 * market order from the venue (ask V5) would close that gap.
 *
 * FEES (engine spec section 7, src/venue/wire.ts)
 * Each side pays its fee in the asset it RECEIVES: a buyer in the base coin, a
 * seller in the quote coin. So "You get" is after the fee.
 *
 * Exact decimal arithmetic throughout (bignumber.js); no float touches an amount.
 * Import-free apart from that, so it is tested without a renderer.
 */
import BigNumber from "bignumber.js";

/** One book level as the book cache holds it: [price, size], whole tokens, as text. */
export type Level = readonly [price: string, size: string] | string[];

export type QuoteMarket = {
  /** Price step, quote coin per whole base coin, as text ("0.0001"). */
  tick: string;
  /** Size step, base coin, as text ("0.1"). */
  lot: string;
  /** Smallest order value in the quote coin, as text ("5"); "0" when none. */
  minNotional: string;
  /** The taker fee in basis points, or null when the market did not say. */
  takerFeeBps: number | null;
};

export type QuoteInput = {
  side: "buy" | "sell";
  /** What the user typed, already normalised (see normaliseTypedAmount). */
  amount: string;
  /** The paying coin's free balance: quote for a buy, base for a sell. null = not known. */
  available: string | null;
  /** The live book, or null while it loads. Any order: this module sorts. */
  book: { bids: Level[]; asks: Level[] } | null;
  market: QuoteMarket;
  /** The price guard in basis points: 100 is 1%. */
  guardBps: number;
};

export type Quote =
  | { kind: "empty" }
  | { kind: "invalid" }
  | { kind: "loading" }
  | { kind: "no-liquidity" }
  /** Some on offer inside the guard, but less than the market's smallest order. */
  | { kind: "too-thin" }
  | { kind: "over-balance"; max: string }
  | { kind: "below-min"; min: string }
  | { kind: "below-lot"; lot: string }
  | {
      kind: "ok";
      /** Base coin quantity of the order, whole lots. */
      qty: string;
      /** The order's limit: the guard price, on the tick. */
      limitPrice: string;
      /** Estimated amount paid at current prices: quote for a buy, base for a sell. */
      pay: string;
      /** The most that can be paid: quote for a buy (qty x limit), base for a sell (qty). */
      payMax: string;
      /** Estimated amount received after the fee: base for a buy, quote for a sell. */
      get: string;
      /** Estimated fee, in the received coin, or null when the fee rate is not known. */
      fee: string | null;
      /** Average price of the estimate. */
      avgPrice: string;
      /**
       * Set when the book, inside the guard, cannot take the whole amount: what it
       * can take, in the unit the user typed (quote for a buy, base for a sell).
       */
      fillable: string | null;
      /** Sell only: what is left below one lot, or null. */
      dust: string | null;
    };

const BN = BigNumber.clone({ EXPONENTIAL_AT: [-40, 40] });

const valid = (text: string | null | undefined): BigNumber | null => {
  if (text === null || text === undefined) return null;
  const n = new BN(text);
  return n.isFinite() && !n.isNegative() ? n : null;
};

/** Down to a whole multiple of step. */
const floorTo = (n: BigNumber, step: BigNumber): BigNumber =>
  step.isZero() ? n : n.div(step).integerValue(BigNumber.ROUND_FLOOR).times(step);
/** Up to a whole multiple of step. */
const ceilTo = (n: BigNumber, step: BigNumber): BigNumber =>
  step.isZero() ? n : n.div(step).integerValue(BigNumber.ROUND_CEIL).times(step);

const levels = (raw: Level[], best: "low" | "high") =>
  raw
    .map((l) => ({ price: valid(l[0]), size: valid(l[1]) }))
    .filter((l): l is { price: BigNumber; size: BigNumber } => !!l.price && !!l.size && l.size.gt(0) && l.price.gt(0))
    .sort((a, b) => (best === "low" ? a.price.comparedTo(b.price) : b.price.comparedTo(a.price)) ?? 0);

/** Walk levels inside the limit, taking `qty` of base; returns the quote value taken. */
const walk = (book: { price: BigNumber; size: BigNumber }[], qty: BigNumber) => {
  let left = qty;
  let value = new BN(0);
  for (const l of book) {
    if (left.lte(0)) break;
    const take = BigNumber.min(left, l.size);
    value = value.plus(take.times(l.price));
    left = left.minus(take);
  }
  return value;
};

const feeOf = (amount: BigNumber, bps: number | null): BigNumber | null =>
  bps === null ? null : amount.times(bps).div(10_000);

export const simpleQuote = (input: QuoteInput): Quote => {
  const { side, market, guardBps } = input;
  if (input.amount.trim() === "") return { kind: "empty" };
  const amount = valid(input.amount);
  if (!amount) return { kind: "invalid" };
  if (amount.isZero()) return { kind: "empty" };
  if (!input.book) return { kind: "loading" };

  const tick = valid(market.tick) ?? new BN(0);
  const lot = valid(market.lot) ?? new BN(0);
  const minNotional = valid(market.minNotional) ?? new BN(0);
  const guard = new BN(guardBps).div(10_000);

  const available = valid(input.available);
  if (available && amount.gt(available)) return { kind: "over-balance", max: available.toFixed() };

  if (side === "buy") {
    const asks = levels(input.book.asks, "low");
    if (asks.length === 0) return { kind: "no-liquidity" };
    const best = asks[0].price;
    // The guard price, down to the tick so it never exceeds the guard; never below the best ask.
    const limit = BigNumber.max(floorTo(best.times(guard.plus(1)), tick), best);
    const inside = asks.filter((l) => l.price.lte(limit));
    const depth = inside.reduce((sum, l) => sum.plus(l.size), new BN(0));
    if (floorTo(depth, lot).isZero()) return { kind: "no-liquidity" };

    // The smallest order the market takes, in lots at the guard price (min_notional is price x qty).
    const minQty = BigNumber.max(lot, ceilTo(minNotional.div(limit), lot));
    const bySpend = floorTo(amount.div(limit), lot);
    if (bySpend.lt(minQty)) return { kind: "below-min", min: minQty.times(limit).toFixed() };
    const qty = BigNumber.min(bySpend, floorTo(depth, lot));
    if (qty.lt(minQty)) return { kind: "too-thin" };
    const payMax = qty.times(limit);

    const pay = walk(inside, qty);
    const fee = feeOf(qty, market.takerFeeBps);
    return {
      kind: "ok",
      qty: qty.toFixed(),
      limitPrice: limit.toFixed(),
      pay: pay.toFixed(),
      payMax: payMax.toFixed(),
      get: (fee ? qty.minus(fee) : qty).toFixed(),
      fee: fee ? fee.toFixed() : null,
      avgPrice: pay.div(qty).toFixed(),
      fillable: qty.lt(bySpend) ? pay.toFixed() : null,
      dust: null,
    };
  }

  const bids = levels(input.book.bids, "high");
  const wanted = floorTo(amount, lot);
  const dust = amount.minus(wanted);
  if (wanted.isZero()) return { kind: "below-lot", lot: lot.toFixed() };
  if (bids.length === 0) return { kind: "no-liquidity" };
  const best = bids[0].price;
  // The guard price, up to the tick so it never sells below the guard; never above the best bid.
  const limit = BigNumber.min(ceilTo(best.times(new BN(1).minus(guard)), tick), best);
  const inside = bids.filter((l) => l.price.gte(limit));
  const depth = floorTo(inside.reduce((sum, l) => sum.plus(l.size), new BN(0)), lot);
  if (depth.isZero()) return { kind: "no-liquidity" };

  const minQty = BigNumber.max(lot, ceilTo(minNotional.div(limit), lot));
  if (wanted.lt(minQty)) return { kind: "below-min", min: minQty.toFixed() };
  const qty = BigNumber.min(wanted, depth);
  if (qty.lt(minQty)) return { kind: "too-thin" };
  const gross = walk(inside, qty);
  const fee = feeOf(gross, market.takerFeeBps);
  return {
    kind: "ok",
    qty: qty.toFixed(),
    limitPrice: limit.toFixed(),
    pay: qty.toFixed(),
    payMax: qty.toFixed(),
    get: (fee ? gross.minus(fee) : gross).toFixed(),
    fee: fee ? fee.toFixed() : null,
    avgPrice: gross.div(qty).toFixed(),
    fillable: qty.lt(wanted) ? qty.toFixed() : null,
    dust: dust.gt(0) ? dust.toFixed() : null,
  };
};

/**
 * The amount for a quick-pick chip: a share of what the user has, cut (never
 * rounded up) to the places shown. 100 is Max: the whole balance as shown,
 * because the fee comes out of what the user receives, not what they pay.
 */
export const amountForShare = (available: string | null, percent: number, decimals: number): string | null => {
  // Cut to the places the screen shows, so Max can leave a crumb below the last shown place.
  const a = valid(available);
  if (!a || percent <= 0) return null;
  const share = percent >= 100 ? a : a.times(percent).div(100);
  return share.decimalPlaces(decimals, BigNumber.ROUND_FLOOR).toFixed();
};
