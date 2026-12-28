// Numeric fields support legacy displays. Actionable amounts use exact strings.

export interface MarketBase {
  id: string; // eg: "123-231"
  name: string; // eg: "BTC/USDT"
  baseAsset: Asset;
  quoteAsset: Asset;
}

export interface Market extends MarketBase {
  minPrice: number;
  minQty: number;
  maxVolume: number;
  minVolume: number;
  basePrecision: number;
  quotePrecision: number;
  price_tick_size: number;
  qty_step_size: number;
  /** The smallest order value in the quote coin, as exact text (`minVolume` is its number). */
  minNotionalText?: string;
  /** Raw gateway integers: base units per lot, quote units per price tick/lot, minimum quote units. */
  orderTerms?: { lot: string; tick: string; minNotional: string };
  /** Fee rates in basis points (venue api.md section 8); absent when the source did not say. */
  makerFeeBps?: number;
  takerFeeBps?: number;
}

export type Asset = {
  id: string;
  ticker: string;
  name: string;
  decimal: number;
};

export type OrderType = "LIMIT" | "MARKET";
// REJECTED: logged and refused by the venue core for a trading rule (venue api.md §5.1).
export type OrderStatus = "OPEN" | "CLOSED" | "CANCELLED" | "REJECTED";
export type OrderSide = "Ask" | "Bid";
export interface Order {
  tradeAddress: string;
  orderId: string;
  price: number;
  priceText?: string | null;
  averagePrice: number;
  type: OrderType;
  status: OrderStatus;
  isReverted: boolean;
  fee: number;
  timestamp: Date;
  market: MarketBase;
  side: OrderSide;
  filledQuantity: string;
  remainingQuantity?: string;
  quantity: string;
}
export type MaybePaginated<T> = {
  data: T;
  nextToken: string | null | undefined;
};
export interface Trade {
  market: MarketBase;
  tradeId: string;
  /** Exact gateway fill terms. Older mapped records may only have the wallet receipt. */
  execution?: { role: "maker" | "taker"; price: string; lots: string };
  price: number;
  priceText?: string;
  qty: number;
  isReverted: boolean;
  fee: number;
  timestamp: Date;
  side: OrderSide;
  base_qty?: string;
  quote_qty: string;
  received?: { coin: string; gross: string; fee: string; net: string | null };
}

export interface PublicTrade {
  priceText?: string;
  qtyText?: string;
  price: number;
  qty: number;
  isReverted: boolean;
  timestamp: Date;
}

export type Ticker = {
  market: string;
  open: number | null;
  close: number | null;
  closeText?: string | null;
  high: number | null;
  low: number | null;
  baseVolume: number | null;
  quoteVolume: number | null;
  currentPrice: number | null;
};
export type Balance = {
  asset: Asset;
  free: number;
  reserved: number;
  /** `free` as exact decimal text, when the source gave it exactly; for amounts the user may spend. */
  freeText?: string;
  reservedText?: string;
};
export type TransactionType = "DEPOSIT" | "WITHDRAW";
// A venue withdrawal's status leads with its state and says why after a colon, in the record's
// terms: "READY: fast lane, paid at once", "WAITING: slow lane opens at block 1240" (venue/funds.ts).
type LaneWord = "PENDING" | "READY" | "WAITING" | "DISPUTED" | "EXPIRED" | "RETURNED" | "REVOKED";
export type TransactionStatus = "PENDING" | "CONFIRMED" | "FAILED" | "READY" | "CLAIMED" | `${LaneWord}: ${string}`;
export type Transaction = {
  txType: TransactionType;
  /** Decimal units from the venue, before conversion for older numeric displays. */
  amountText?: string;
  amount: number;
  fee: number;
  timestamp: Date;
  status: TransactionStatus;
  asset: Asset;
  isReverted: boolean;
  stid: number;
  /** Exact sequence number from the settlement deposit log. */
  ingressNonce?: string;
  /** Finalized block where the deposit log was read. */
  logReadBlock?: string;
  snapshot_id?: number;
  /** About how long until a waiting send can be paid. Absent when the network does not show it. */
  opensInMs?: number;
  // A venue withdrawal's position in its snapshot's tree, which its claim names (api.md §7).
  index?: number;
};


