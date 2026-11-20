// How each list is ordered (docs/INDEXER.md section 3), as comparisons on checked rows. Sequence and
// block numbers are u64 digits, compared as bigint. Import-free apart from the types.
import type { HistoryKind, IndexedDeposit, IndexedOrder, IndexedTrade, IndexedWithdrawal, RowOf } from "./types";

const big = (a: string, b: string): number => {
  const x = BigInt(a);
  const y = BigInt(b);
  return x < y ? -1 : x > y ? 1 : 0;
};
const num = (a: number, b: number): number => (a < b ? -1 : a > b ? 1 : 0);

// Trades: by log position, seq then fill. Two rows at one position are one fill.
export const compareTrades = (a: IndexedTrade, b: IndexedTrade): number => big(a.seq, b.seq) || num(a.fill, b.fill);

// Orders: by the outcome's time, then the order id.
export const compareOrders = (a: IndexedOrder, b: IndexedOrder): number => num(a.tsMs, b.tsMs) || big(a.id, b.id);

const eventIndex = (id: string): string => id.slice(id.indexOf("-") + 1);
export const compareDeposits = (a: IndexedDeposit, b: IndexedDeposit): number =>
  big(a.blockNumber, b.blockNumber) || big(eventIndex(a.id), eventIndex(b.id));

export const compareWithdrawals = (a: IndexedWithdrawal, b: IndexedWithdrawal): number =>
  big(a.blockNumber, b.blockNumber) || big(a.snapshotId, b.snapshotId) || num(a.index, b.index);

export const COMPARE: { [K in HistoryKind]: (a: RowOf[K], b: RowOf[K]) => number } = {
  trades: compareTrades,
  orders: compareOrders,
  deposits: compareDeposits,
  withdrawals: compareWithdrawals,
};

// The position a list's cursor stands at, as the app stores it beside the GraphQL cursor: for trades
// the log position (seq and fill), never the block; for orders the snapshot that reported the
// outcome; for transfers the block. Only the leading sort key is compared when checking the indexer's order, because the
// database's text order of ids need not be JavaScript's.
export type Position =
  | { kind: "trades"; seq: string; fill: number }
  | { kind: "orders"; snapshotId: string; id: string }
  | { kind: "deposits"; blockNumber: string; id: string }
  | { kind: "withdrawals"; blockNumber: string; id: string };

export const positionOf = <K extends HistoryKind>(kind: K, row: RowOf[K]): Position => {
  switch (kind) {
    case "trades": {
      const t = row as IndexedTrade;
      return { kind, seq: t.seq, fill: t.fill };
    }
    case "orders": {
      const o = row as IndexedOrder;
      return { kind, snapshotId: o.snapshotId, id: o.id };
    }
    default: {
      const d = row as IndexedDeposit | IndexedWithdrawal;
      return { kind: kind as "deposits" | "withdrawals", blockNumber: d.blockNumber, id: d.id };
    }
  }
};

// Whether `next` may follow `prev` in the indexer's order. Trades must move strictly forward (a fill
// is at one position); orders and transfers may share their leading key.
export const follows = (prev: Position, next: Position): boolean => {
  if (prev.kind !== next.kind) return false;
  switch (next.kind) {
    case "trades": {
      const p = prev as Extract<Position, { kind: "trades" }>;
      return big(p.seq, next.seq) < 0 || (big(p.seq, next.seq) === 0 && p.fill < next.fill);
    }
    case "orders":
      return big((prev as Extract<Position, { kind: "orders" }>).snapshotId, next.snapshotId) <= 0;
    default:
      return big((prev as { blockNumber: string }).blockNumber, next.blockNumber) <= 0;
  }
};

// A stored position from an older version or a damaged store, checked field by field so a bad one is
// dropped rather than thrown out of a comparison.
const DIGITS = /^(0|[1-9][0-9]*)$/;
const digits = (v: unknown): boolean => typeof v === "string" && DIGITS.test(v);
export const isPosition = (kind: HistoryKind, v: unknown): v is Position => {
  if (typeof v !== "object" || v === null) return false;
  const p = v as Record<string, unknown>;
  if (p.kind !== kind) return false;
  switch (kind) {
    case "trades":
      return digits(p.seq) && Number.isSafeInteger(p.fill) && (p.fill as number) >= 0;
    case "orders":
      return digits(p.snapshotId) && digits(p.id);
    default:
      return digits(p.blockNumber) && typeof p.id === "string" && p.id !== "";
  }
};
