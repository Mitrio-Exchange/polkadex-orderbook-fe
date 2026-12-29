import BigNumber from "bignumber.js";
import { perLotPrice, pow10, priceText, ratioText, textUnits, unitsText } from "@orderbook/core/utils/orderbookService/venue/units";
import type { PriceDraftMarket } from "./priceDraft";
import type { AdvancedDraft } from "./draft";

type Market = PriceDraftMarket & { makerFeeBps?: number; takerFeeBps?: number };
type Book = { bids: string[][]; asks: string[][] };
type Level = { price: bigint; lots: bigint };
const maxUnits = (1n << 128n) - 1n;
const min = (a: bigint, b: bigint) => a < b ? a : b;

const validRate = (bps?: number): bps is number =>
  bps !== undefined && Number.isInteger(bps) && bps >= 0 && bps <= 10000;
export const feeRate = (bps?: number) => validRate(bps) ? unitsText(BigInt(bps), 2) + "%" : null;

/** Keep the original decimal strings for both the visible row and the draft. */
export function bestLevels(rows: string[][], side: "Bid" | "Ask") {
  return [...rows].sort(([a], [b]) => (new BigNumber(a).comparedTo(b) ?? 0) * (side === "Bid" ? -1 : 1));
}

function readTerms(market: Market) {
  const { orderTerms, baseAsset: { decimal: baseDecimals }, quoteAsset: { decimal: quoteDecimals } } = market;
  if (!orderTerms || ![baseDecimals, quoteDecimals].every(n => Number.isInteger(n) && n >= 0 && n <= 38)) return null;
  if (![orderTerms.lot, orderTerms.tick, orderTerms.minNotional].every(n => /^\d{1,39}$/.test(n))) return null;
  const lot = BigInt(orderTerms.lot), tick = BigInt(orderTerms.tick), minimum = BigInt(orderTerms.minNotional);
  return lot && tick && lot <= maxUnits && tick <= maxUnits && minimum <= maxUnits
    ? { lot, tick, minimum, baseDecimals, quoteDecimals } : null;
}

export type BidRange = { below: string; amount: string };
export type DisplayLevel = string[] | BidRange;

/** Group a display snapshot in integral venue ticks before limiting the visible rows. */
export function groupLevels(market: Market, rows: string[][], side: "Bid" | "Ask", multiple: 10 | 100) {
  const terms = readTerms(market);
  if (!terms) return null;
  const step = BigInt(multiple) * terms.tick;
  const buckets = new Map<bigint, bigint>();
  for (const [rawPrice, rawSize] of rows) {
    const price = perLotPrice(rawPrice, terms);
    const size = textUnits(rawSize, terms.baseDecimals);
    if (!price || price % terms.tick !== 0n || !size || size % terms.lot !== 0n) return null;
    const boundary = (side === "Ask" ? price + step - 1n : price) / step * step;
    buckets.set(boundary, (buckets.get(boundary) ?? 0n) + size);
  }
  // Only positive bids can fall below the first full step. Keep their
  // total after the priced bids, without providing a price to select.
  const low = buckets.get(0n);
  buckets.delete(0n);
  const priced: string[][] = [];
  for (const [price, size] of buckets) {
    // Only offer prices that fit the order form's 38 decimal places exactly.
    const text = priceText(price, terms);
    if (perLotPrice(text, terms) !== price) return null;
    priced.push([text, unitsText(size, terms.baseDecimals)]);
  }
  const levels: DisplayLevel[] = bestLevels(priced, side);
  if (low !== undefined) {
    // The label is never an order price. Allow enough places for all
    // factors of 2 or 5 in a u128 lot, then reject repeating fractions.
    const below = ratioText(step * pow10(terms.baseDecimals),
      terms.lot * pow10(terms.quoteDecimals), 128 + terms.quoteDecimals);
    if (perLotPrice(below, terms) !== step) return null;
    levels.push({ below, amount: unitsText(low, terms.baseDecimals) });
  }
  return levels;
}

function fillAtBook(levels: Level[], maxLots: bigint, budget: bigint) {
  let lots = 0n, value = 0n;
  for (const level of levels) {
    const take = min(level.lots, min(maxLots - lots, (budget - value) / level.price));
    lots += take;
    value += take * level.price;
    if (lots === maxLots || take < level.lots) break;
  }
  return { lots, value };
}

/** A share edits base quantity. All costs and fee estimates use integer venue units. */
export function advancedSizing(market: Market, draft: AdvancedDraft, available: string | null, book: Book | null) {
  const buy = draft.side === "Bid";
  const limit = draft.type === "LIMIT";
  const terms = readTerms(market);
  const basePlaces = market.baseAsset.decimal, quotePlaces = market.quoteAsset.decimal;
  const funds = terms && available !== null ? textUnits(available, buy ? quotePlaces : basePlaces) : null;
  const limitPrice = limit && terms ? perLotPrice(draft.price, terms) : null;
  const onTick = (p: bigint | null): p is bigint => !!terms && p !== null && p > 0n && p <= maxUnits && p % terms.tick === 0n;
  const levels: Level[] = [];
  if (!limit && terms && book) {
    for (const [p, size] of bestLevels(buy ? book.asks : book.bids, buy ? "Ask" : "Bid")) {
      const price = perLotPrice(p, terms), units = textUnits(size, basePlaces);
      if (!onTick(price) || units === null || units <= 0n || units % terms.lot !== 0n) {
        levels.length = 0;
        break;
      }
      levels.push({ price, lots: units / terms.lot });
    }
  }
  const quantity = terms ? textUnits(draft.amount, basePlaces) : null;
  const lots = terms && quantity && quantity <= maxUnits && quantity % terms.lot === 0n ? quantity / terms.lot : null;
  const fill = !limit && lots ? fillAtBook(levels, lots, maxUnits) : null;
  const value = lots && onTick(limitPrice) ? lots * limitPrice : fill && fill.lots === lots ? fill.value : null;
  const received = value === null ? null : buy ? quantity : value;
  const fee = (bps?: number) => received !== null && validRate(bps)
    ? unitsText(received * BigInt(bps) / 10000n, buy ? basePlaces : quotePlaces) : null;
  const spend = buy ? value : quantity;

  function quantityFor(percent: number) {
    if (!terms || funds === null || funds > maxUnits || !Number.isInteger(percent) || percent < 1 || percent > 100) return null;
    const budget = funds * BigInt(percent) / 100n;
    let count: bigint, quote: bigint;
    if (limit) {
      if (!onTick(limitPrice)) return null;
      count = budget / (buy ? limitPrice : terms.lot);
      quote = count * limitPrice;
    } else {
      const fill = fillAtBook(levels, buy ? maxUnits : budget / terms.lot, buy ? budget : maxUnits);
      count = fill.lots;
      quote = fill.value;
    }
    const units = count * terms.lot;
    return units && units <= maxUnits && quote >= terms.minimum && quote <= maxUnits ? unitsText(units, basePlaces) : null;
  }

  return {
    quantityFor,
    total: value !== null ? unitsText(value, quotePlaces) : null,
    percent: funds && spend !== null ? Number(min(100n, spend * 100n / funds)) : 0,
    makerFee: fee(market.makerFeeBps),
    takerFee: fee(market.takerFeeBps),
  };
}
