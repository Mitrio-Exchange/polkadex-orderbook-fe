// number type can be used for all calculations as it supports up to 15 digits after decimal point
// while max precision of backend is 8 digits after decimal point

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
  averagePrice: number;
  type: OrderType;
  status: OrderStatus;
  isReverted: boolean;
  fee: number;
  timestamp: Date;
  market: MarketBase;
  side: OrderSide;
  filledQuantity: string;
  quantity: string;
}
export type MaybePaginated<T> = {
  data: T;
  nextToken: string | null | undefined;
};
export interface Trade {
  market: MarketBase;
  tradeId: string;
  price: number;
  qty: number;
  isReverted: boolean;
  fee: number;
  timestamp: Date;
  side: OrderSide;
  quote_qty: string;
}

export interface PublicTrade {
  price: number;
  qty: number;
  isReverted: boolean;
  timestamp: Date;
}

export type Ticker = {
  market: string;
  open: number | null;
  close: number | null;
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
};
export type TransactionType = "DEPOSIT" | "WITHDRAW";
export type TransactionStatus = "PENDING" | "CONFIRMED" | "FAILED" | "READY";
export type Transaction = {
  txType: TransactionType;
  amount: number;
  fee: number;
  timestamp: Date;
  status: TransactionStatus;
  asset: Asset;
  isReverted: boolean;
  stid: number;
  snapshot_id?: number;
};

export interface TransactionHistoryProps<T = null> {
  address: string;
  from: string;
  to: string;
  limit: number;
  pageParams: T;
  transaction_type: "DEPOSIT" | "WITHDRAW";
}

