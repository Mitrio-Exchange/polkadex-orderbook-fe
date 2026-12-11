// The indexer's rows as the app keeps them (docs/INDEXER.md section 2), after rows.ts has checked
// each one at the boundary. Amounts stay strings of the chain's integer units; ids, sequence and
// block numbers stay strings of digits (a u64 does not fit a double) and are compared as bigint;
// times in milliseconds are safe integers. Accounts are lowercase 0x hex public keys.
//
// VenueTrade and VenueOrder are unconfirmed until the venue's formats.md section 10 is read
// (INDEXER.md section 2); change them with the schema, not ahead of it.

export type Side = "buy" | "sell";
export type Hex32 = string;
export type Digits = string;

export type IndexedTrade = {
  id: string; // "<seq>:<makerOrder>:<takerOrder>", the app's trade id
  seq: Digits;
  fill: number;
  snapshotId: Digits;
  blockNumber: Digits;
  tsMs: number;
  market: string;
  price: Digits;
  lots: Digits;
  quoteAmount: Digits;
  makerSide: Side;
  maker: Hex32;
  makerOrder: Digits;
  makerFee: Digits;
  taker: Hex32;
  takerOrder: Digits;
  takerFee: Digits;
  // The snapshot that proved this row was later revoked: the row is kept, marked, and never shown
  // as proven (docs/INDEXER.md, a contract proposal until the indexer exists).
  revoked: boolean;
};

export type OrderOutcome = "resting" | "filled" | "cancelled" | "closed" | "rejected";

export type IndexedOrder = {
  id: Digits; // the order's id: the seq of the entry that accepted it
  snapshotId: Digits;
  account: Hex32;
  market: string;
  side: Side;
  type: "limit" | "market";
  price: Digits | null;
  lots: Digits;
  filledLots: Digits;
  outcome: OrderOutcome;
  reason: string | null;
  tsMs: number;
  revoked: boolean;
};

export type IndexedDeposit = {
  id: string; // "<blockNumber>-<eventIndex>"
  blockNumber: Digits;
  timestamp: string; // as the indexer wrote it, with its zone
  timeMs: number;
  extrinsicHash: Hex32 | null; // null for bridge arrivals
  account: Hex32;
  asset: string;
  amount: Digits;
};

export type IndexedWithdrawal = {
  id: string; // "<snapshotId>-<index>"
  snapshotId: Digits;
  index: number;
  blockNumber: Digits;
  timestamp: string;
  timeMs: number;
  extrinsicHash: Hex32 | null;
  account: Hex32;
  recipient: Hex32;
  asset: string;
  amount: Digits;
};

export type IndexerHealth = {
  lastProcessedHeight: Digits;
  targetHeight: Digits;
  genesisHash: Hex32 | null; // null when the indexer did not say
  deployment: string | null; // canonical text of _metadata.deployments; null when not said
};

export type HistoryKind = "trades" | "orders" | "deposits" | "withdrawals";

export type RowOf = {
  trades: IndexedTrade;
  orders: IndexedOrder;
  deposits: IndexedDeposit;
  withdrawals: IndexedWithdrawal;
};

// Why a read failed, classified. `detail` is for logs and an Advanced details line, never a screen's
// sentence: words come from src/copy, chosen by `kind`.
export class CollectionSourceChanged extends Error {}

export type IndexerFailureKind =
  | "notConfigured"
  | "network"
  | "timeout"
  | "aborted"
  | "http"
  | "graphql"
  | "malformed"
  // The indexer serves another chain, or did not say which: nothing from it is stored or shown.
  | "wrongChain"
  | "chainUnverified"
  | "deploymentChanged";

export type IndexerFailure = { kind: IndexerFailureKind; detail: string; status?: number };

export type Result<T> = { ok: true; value: T } | { ok: false; error: IndexerFailure };
