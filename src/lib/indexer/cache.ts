// The browser's own copy of an account's history (docs/ARCHITECTURE.md section 4): one list per
// chain (genesis hash), account (hex key) and kind, each with its rows, the cursor it resumes from
// and when it was last refreshed. A refresh asks only for rows after the cursor; rows are deduped by
// id, and for orders the newest row per id wins (docs/INDEXER.md section 3).
//
// The cache is a convenience: clearing it loses nothing, the indexer rebuilds it. Storage sits
// behind HistoryStorage so this logic is import-free and tested with the memory store; when
// IndexedDB is missing or throws (private mode, quota) the lists live in memory for the session and
// the returned state says so.
import { readDeposit, readOrder, readTrade, readWithdrawal, RowProblem } from "./rows";
import type { Collected } from "./client";
import { COMPARE, isPosition, positionOf, type Position } from "./order";
import type { HistoryKind, IndexedOrder, IndexerFailure, RowOf } from "./types";

export interface HistoryStorage {
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<void>;
  // Every key starting with `prefix`; "" is everything.
  removePrefix(prefix: string): Promise<void>;
}

export type StorageMode =
  | { kind: "indexeddb" }
  | { kind: "memory"; reason: "unavailable" | "failed" };

// 2: orders page by snapshot (their position names it), and each list keeps the indexer deployment
// it was read from. A version 1 list is dropped and read again.
export const LIST_VERSION = 2;

export type StoredList<K extends HistoryKind = HistoryKind> = {
  version: typeof LIST_VERSION;
  kind: K;
  rows: RowOf[K][];
  cursor: string | null; // the indexer's GraphQL cursor to resume after
  position: Position | null; // where that cursor stands: for trades seq and fill, never the block
  refreshedAt: number | null; // ms of the last refresh that ended without a failure
  complete: boolean; // false while rows beyond the page budget, or after a failure, wait
  deployment: string | null; // the indexer deployment the rows came from; null when it did not say
};

export type ListState<K extends HistoryKind = HistoryKind> = {
  kind: K;
  rows: RowOf[K][];
  refreshedAt: number | null;
  ageMs: number | null;
  complete: boolean;
  storage: StorageMode;
  // This read's failure; the rows are then what the browser already had.
  error: IndexerFailure | null;
  // Whether this refresh read every revoked snapshot and applied it to the rows. False means a row
  // may belong to a snapshot revoked since it was cached: nothing may be shown as proven.
  revocationsChecked: boolean;
};

const HEX32 = /^0x[0-9a-f]{64}$/;

// A list's key. Both parts are lowercase hex, so two spellings of one account share one list.
export const listKey = (genesis: string, account: string, kind: HistoryKind): string | null => {
  const g = genesis.toLowerCase();
  const a = account.toLowerCase();
  return HEX32.test(g) && HEX32.test(a) ? `${g}|${a}|${kind}` : null;
};

export const memoryStorage = (): HistoryStorage => {
  const map = new Map<string, string>();
  return {
    get: async (key) => (map.has(key) ? JSON.parse(map.get(key) as string) : undefined),
    put: async (key, value) => {
      map.set(key, JSON.stringify(value));
    },
    removePrefix: async (prefix) => {
      for (const key of [...map.keys()]) if (key.startsWith(prefix)) map.delete(key);
    },
  };
};

// Storage that falls back to memory, for the rest of the session, on the first failure of the
// browser's store. `mode()` says which one is in use and why.
export type ResilientStorage = HistoryStorage & { mode: () => StorageMode };

export const resilientStorage = (
  primary: HistoryStorage | null,
  whyNot: "unavailable" | "failed" = "unavailable"
): ResilientStorage => {
  const memory = memoryStorage();
  let current: StorageMode = primary ? { kind: "indexeddb" } : { kind: "memory", reason: whyNot };
  const run = async <T>(op: (s: HistoryStorage) => Promise<T>): Promise<T> => {
    if (primary && current.kind === "indexeddb") {
      try {
        return await op(primary);
      } catch {
        current = { kind: "memory", reason: "failed" };
      }
    }
    return op(memory);
  };
  return {
    get: (key) => run((s) => s.get(key)),
    put: (key, value) => run((s) => s.put(key, value)),
    // Clearing reaches both stores: after a failover the browser's store may still hold rows from
    // before it, and a clear must not leave them to reappear next session. Best effort on the
    // browser's store; the memory copy is always cleared.
    removePrefix: async (prefix) => {
      if (primary && current.kind !== "indexeddb") {
        await primary.removePrefix(prefix).catch(() => undefined);
      }
      await run((s) => s.removePrefix(prefix));
      if (current.kind !== "indexeddb") await memory.removePrefix(prefix);
    },
    mode: () => current,
  };
};

const empty = <K extends HistoryKind>(kind: K): StoredList<K> => ({
  version: LIST_VERSION,
  kind,
  rows: [],
  cursor: null,
  position: null,
  refreshedAt: null,
  complete: false,
  deployment: null,
});

const rowReaders = { deposits: readDeposit, withdrawals: readWithdrawal, trades: readTrade, orders: readOrder };

function storedRow(kind: HistoryKind, value: unknown, account?: string): boolean {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  // GraphQL sends trade and order milliseconds as digits. The cache keeps the parsed number.
  const input = (kind === "trades" || kind === "orders") && typeof row.tsMs === "number"
    ? { ...row, tsMs: String(row.tsMs) } : row;
  try {
    const parsed = rowReaders[kind](input, "cache");
    if (account !== undefined) {
      const matches = "maker" in parsed
        ? parsed.maker === account || parsed.taker === account
        : parsed.account === account;
      if (!matches) return false;
    }
    return Object.entries(parsed).every(([field, expected]) => row[field] === expected);
  } catch (error) {
    if (error instanceof RowProblem) return false;
    throw error;
  }
}

type TransferKind = "deposits" | "withdrawals";

function validTransferTraversal<K extends TransferKind>(
  { rows, kind, position, complete, refreshedAt }: StoredList<K>
): boolean {
  if (complete && refreshedAt === null) return false;
  if (rows.length === 0) return position === null;
  if (!position || !("blockNumber" in position)) return false;
  if (position.blockNumber !== rows[rows.length - 1].blockNumber) return false;

  const seen = new Set<string>();
  let foundPosition = false;
  for (const [i, row] of rows.entries()) {
    if (seen.has(row.id) || (i > 0 && COMPARE[kind](rows[i - 1], row) >= 0)) return false;
    seen.add(row.id);
    // The database can return same-block IDs in text order. The saved rows use numeric order.
    if (row.blockNumber === position.blockNumber && row.id === position.id) foundPosition = true;
  }
  return foundPosition;
}

// A stored list from an older version or a damaged store is dropped, not repaired: the indexer
// rebuilds it.
export const readStored = <K extends HistoryKind>(kind: K, value: unknown, account?: string): StoredList<K> => {
  if (typeof value !== "object" || value === null) return empty(kind);
  const v = value as Partial<StoredList<K>>;
  const expectedAccount = account?.toLowerCase();
  const ok =
    v.version === LIST_VERSION &&
    v.kind === kind &&
    Array.isArray(v.rows) &&
    v.rows.every((row) => storedRow(kind, row, expectedAccount)) &&
    (v.cursor === null || (typeof v.cursor === "string" && v.cursor !== "")) &&
    (v.position === null || isPosition(kind, v.position)) &&
    (v.deployment === null || (typeof v.deployment === "string" && v.deployment !== "")) &&
    (v.refreshedAt === null || (typeof v.refreshedAt === "number" && Number.isFinite(v.refreshedAt))) &&
    typeof v.complete === "boolean" &&
    // A cursor and its position travel together.
    (v.cursor === null) === (v.position === null);
  if (!ok) return empty(kind);
  if ((kind === "deposits" || kind === "withdrawals") && !validTransferTraversal(v as StoredList<TransferKind>)) {
    return empty(kind);
  }
  return v as StoredList<K>;
};

// For orders the newest outcome wins: the later time, then the later snapshot.
const newer = (a: IndexedOrder, b: IndexedOrder): boolean =>
  a.tsMs > b.tsMs || (a.tsMs === b.tsMs && BigInt(a.snapshotId) >= BigInt(b.snapshotId));

export const mergeRows = <K extends HistoryKind>(kind: K, existing: RowOf[K][], incoming: RowOf[K][]): RowOf[K][] => {
  const byId = new Map<string, RowOf[K]>();
  for (const row of existing) byId.set(row.id, row);
  for (const row of incoming) {
    const before = byId.get(row.id);
    if (kind === "orders" && before && !newer(row as IndexedOrder, before as IndexedOrder)) continue;
    byId.set(row.id, row);
  }
  const compare = COMPARE[kind] as (a: RowOf[K], b: RowOf[K]) => number;
  return [...byId.values()].sort(compare);
};

const stateOf = <K extends HistoryKind>(
  list: StoredList<K>,
  storage: StorageMode,
  now: number,
  error: IndexerFailure | null,
  revocationsChecked = false
): ListState<K> => ({
  kind: list.kind,
  rows: list.rows,
  refreshedAt: list.refreshedAt,
  ageMs: list.refreshedAt === null ? null : Math.max(0, now - list.refreshedAt),
  complete: list.complete,
  storage,
  error,
  revocationsChecked,
});

// The indexer marks a revoked snapshot's rows in place, but a list's cursor has usually passed them
// by then, so every refresh applies the revoked snapshot ids to the rows already cached. A mark is
// never taken back: a revoke is permanent, and a failed read is not evidence of anything.
export const withRevocations = <K extends HistoryKind>(kind: K, rows: RowOf[K][], revoked: ReadonlySet<string>): RowOf[K][] =>
  kind !== "trades" && kind !== "orders"
    ? rows
    : rows.map((row) => {
        const r = row as RowOf["trades" | "orders"];
        return !r.revoked && revoked.has(r.snapshotId) ? ({ ...r, revoked: true } as RowOf[K]) : row;
      });

export type CacheDeps = {
  storage: ResilientStorage;
  now: () => number;
};

export type ListArgs<K extends HistoryKind> = { genesis: string; account: string; kind: K };

const badKey = <K extends HistoryKind>(deps: CacheDeps, kind: K): ListState<K> =>
  stateOf(empty(kind), deps.storage.mode(), deps.now(), { kind: "malformed", detail: "the chain or the account is not a 32-byte hex key" });

// What the browser has, without asking the indexer: the first paint.
export const readList = async <K extends HistoryKind>(deps: CacheDeps, args: ListArgs<K>): Promise<ListState<K>> => {
  const key = listKey(args.genesis, args.account, args.kind);
  if (key === null) return badKey(deps, args.kind);
  const stored = readStored(args.kind, await deps.storage.get(key), args.account);
  return stateOf(stored, deps.storage.mode(), deps.now(), null);
};

// What the indexer said about itself in this refresh (its _metadata), checked before anything it
// serves is stored: rows go under a chain's key only when the indexer says it serves that chain.
export type ChainCheck = { genesisHash: string | null; deployment: string | null };

const chainFailure = (args: { genesis: string }, chain: ChainCheck): IndexerFailure | null => {
  if (chain.genesisHash === null) return { kind: "chainUnverified", detail: "the indexer did not say which chain it serves" };
  if (chain.genesisHash.toLowerCase() !== args.genesis.toLowerCase()) return { kind: "wrongChain", detail: `the indexer serves ${chain.genesisHash}` };
  return null;
};

// Pages after the stored cursor, through `pages` (IndexerClient.pages, or null when no indexer is
// configured), from an indexer whose chain was checked in the same refresh (`chain`, from its
// health; null when health could not be read, which stores nothing). Rows a refresh gathered
// before a failure are kept and the cursor moves past them; the refresh time moves only when the
// refresh ended without a failure. A list read from another deployment is read again from the
// start, and so is a list whose stored cursor the indexer refuses (once per refresh).
export const refreshList = async <K extends HistoryKind>(
  deps: CacheDeps & {
    pages: ((kind: K, account: string, after: string | null, since: Position | null) => Promise<Collected<RowOf[K]>>) | null;
    chain: ChainCheck | null;
    // Every revoked snapshot id, read from the same indexer in this refresh (client.revokedSnapshots);
    // null or absent when that read failed or was not made.
    revoked?: ReadonlySet<string> | null;
  },
  args: ListArgs<K>
): Promise<ListState<K>> => {
  const key = listKey(args.genesis, args.account, args.kind);
  if (key === null) return badKey(deps, args.kind);
  let stored = readStored(args.kind, await deps.storage.get(key), args.account);
  if (deps.pages === null) {
    return stateOf(stored, deps.storage.mode(), deps.now(), { kind: "notConfigured", detail: "INDEXER_URL is empty" });
  }
  if (deps.chain === null) {
    return stateOf(stored, deps.storage.mode(), deps.now(), { kind: "chainUnverified", detail: "the indexer's health was not read" });
  }
  const refused = chainFailure(args, deps.chain);
  if (refused) return stateOf(stored, deps.storage.mode(), deps.now(), refused);
  const deployment = deps.chain.deployment;
  if (stored.deployment !== null && deployment !== null && stored.deployment !== deployment) stored = empty(args.kind);

  const account = args.account.toLowerCase();
  let got = await deps.pages(args.kind, account, stored.cursor, stored.position);
  // A stored cursor the indexer no longer accepts (a rebuilt or re-ordered database) would block the
  // list for good: read once from the start. A new traversal owns its rows and cursor together.
  if (got.error?.kind === "graphql" && got.rows.length === 0 && stored.cursor !== null) {
    got = await deps.pages(args.kind, account, null, null);
    if (got.error === null || got.rows.length > 0) stored = empty(args.kind);
  }
  const last = got.rows.length > 0 ? positionOf(args.kind, got.rows[got.rows.length - 1]) : stored.position;
  const now = deps.now();
  const revoked = deps.revoked ?? null;
  const merged = mergeRows(args.kind, stored.rows, got.rows);
  const next: StoredList<K> = {
    version: LIST_VERSION,
    kind: args.kind,
    rows: revoked === null ? merged : withRevocations(args.kind, merged, revoked),
    cursor: got.rows.length > 0 ? got.endCursor : stored.cursor,
    position: last,
    refreshedAt: got.error === null ? now : stored.refreshedAt,
    complete: got.error === null && !got.hasMore,
    deployment: deployment ?? stored.deployment,
  };
  // A cursor never moves without its position, or the reverse.
  if ((next.cursor === null) !== (next.position === null)) {
    next.cursor = stored.cursor;
    next.position = stored.position;
  }
  await deps.storage.put(key, next);
  return stateOf(next, deps.storage.mode(), now, got.error, revoked !== null);
};

// Forget one account on one chain, one chain, or everything. Nothing is lost: the indexer rebuilds it.
export type ClearScope = Record<string, never> | { genesis: string } | { genesis: string; account: string };

export const clearHistory = async (storage: HistoryStorage, scope: ClearScope = {}): Promise<void> => {
  const g = "genesis" in scope ? scope.genesis.toLowerCase() : undefined;
  const a = "account" in scope ? scope.account.toLowerCase() : undefined;
  const prefix = g === undefined ? "" : a === undefined ? `${g}|` : `${g}|${a}|`;
  await storage.removePrefix(prefix);
};
