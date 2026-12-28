// The indexer's GraphQL client (docs/INDEXER.md section 3): a plain fetch POST, no dependency.
//
// Every call resolves to a Result; nothing here throws at a caller, and a failure carries a kind
// (network, timeout, aborted, http, graphql, malformed) for the screen to word from src/copy, with
// the technical detail kept apart. Every row is checked by rows.ts before it is returned, and a page
// with one bad row is refused whole: the list's cursor then stays where it was, so a later fix in
// the indexer fills the gap instead of the app skipping past it forever.
import { historyHeight } from "@/lib/account/removalHistory";
import { accountHex, isHex32 } from "./account";
import { follows, positionOf, type Position } from "./order";
import { COLLECTION_RECORD, CONNECTION, HEALTH, MARKET_TRADES, MY_QUERY, NEWEST_QUERY, ORDER_RANGE, ORDER_RECORD, REVOKED_SNAPSHOTS, TRADE_RANGE } from "./queries";
import { INDEXED_MARKET, RowProblem, readDeposit, readHealth, readOrder, readTrade, readWithdrawal } from "./rows";
import { CollectionSourceChanged } from "./types";
import type { HistoryKind, IndexerFailure, IndexerHealth, IndexedTrade, Result, RowOf } from "./types";

export type CollectionTarget = {
  genesis: string;
  account: string;
  snapshotId: number;
  index: number;
  asset: string;
  amount: string; // exact smallest units
};

export type FetchLike = (
  url: string,
  init: {
    method: "POST";
    headers: Record<string, string>;
    body: string;
    signal: AbortSignal;
    credentials: "omit";
    redirect: "error";
  }
) => Promise<{
  ok: boolean;
  status: number;
  text: () => Promise<string>;
  headers?: { get: (name: string) => string | null } | null;
  body?: ReadableStream<Uint8Array> | null;
}>;

// The largest reply read, in bytes. A page of 500 rows is far below it; a larger reply is refused
// before it is parsed, so a broken or hostile indexer cannot exhaust the tab's memory.
export const MAX_REPLY_BYTES = 8 * 1024 * 1024;

class TooLarge extends Error {}

// Reads the reply body up to `cap` bytes: by its stream when there is one, stopping as soon as the
// cap is passed; otherwise by text(), checked after.
const readCapped = async (
  response: Awaited<ReturnType<FetchLike>>,
  cap: number
): Promise<string> => {
  const declared = Number(response.headers?.get("content-length") ?? NaN);
  if (Number.isFinite(declared) && declared > cap) throw new TooLarge();
  const stream = response.body;
  if (stream && typeof stream.getReader === "function") {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let size = 0;
    let out = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > cap) {
        await reader.cancel().catch(() => undefined);
        throw new TooLarge();
      }
      out += decoder.decode(value, { stream: true });
    }
    return out + decoder.decode();
  }
  const text = await response.text();
  // A JavaScript string's length counts UTF-16 units, at most the byte count of its UTF-8 form.
  if (text.length > cap) throw new TooLarge();
  return text;
};

export const PAGE_SIZE_DEFAULT = 100;
export const PAGE_SIZE_MAX = 500;
export const MAX_PAGES_DEFAULT = 20;
export const MAX_PAGES_LIMIT = 100;
export const TIMEOUT_MS_DEFAULT = 15_000;

const supportsRange = (kind: HistoryKind) => kind === "trades" || kind === "orders";
type HistoryRange = { fromMs: number; throughMs: number };
const validDate = (ms: number) => Number.isSafeInteger(ms) && Number.isFinite(new Date(ms).getTime());
const validHistoryRange = (r: HistoryRange | undefined) =>
  r !== undefined && validDate(r.fromMs) && validDate(r.throughMs) && r.fromMs <= r.throughMs;

type AccountRead = { signal?: AbortSignal; previousDeployment?: string | null; range?: HistoryRange;
  // For showing deposits and sends. A stored cursor of a cached list goes forward.
  newestFirst?: boolean };

export type ClientOptions = {
  url: string;
  fetch?: FetchLike;
  timeoutMs?: number;
  pageSize?: number;
  maxPages?: number;
  maxReplyBytes?: number;
};

export type Page<T> = { rows: T[]; hasNextPage: boolean; endCursor: string | null; source?: IndexerHealth };

// What a run of pages gathered. `rows` are every checked row up to the last good page and
// `endCursor` is that page's cursor (the one to resume from); `error` says why it stopped early;
// `hasMore` says the indexer has rows beyond the page budget.
export type Collected<T> = {
  source?: IndexerHealth; // The last successfully read range page.
  rows: T[];
  endCursor: string | null;
  hasMore: boolean;
  pages: number;
  error: IndexerFailure | null;
};

const fail = (kind: IndexerFailure["kind"], detail: string, status?: number): { ok: false; error: IndexerFailure } => ({
  ok: false,
  error: status === undefined ? { kind, detail } : { kind, detail, status },
});

const clamp = (value: number | undefined, fallback: number, max: number): number =>
  value === undefined || !Number.isFinite(value) ? fallback : Math.min(max, Math.max(1, Math.floor(value)));

const short = (text: string): string => (text.length > 300 ? `${text.slice(0, 300)}...` : text);

const READERS: { [K in HistoryKind]: (v: unknown, where: string) => RowOf[K] } = {
  trades: readTrade,
  orders: readOrder,
  deposits: readDeposit,
  withdrawals: readWithdrawal,
};

const belongsTo = <K extends HistoryKind>(kind: K, row: RowOf[K], hex: string): boolean =>
  kind === "trades"
    ? (row as IndexedTrade).maker === hex || (row as IndexedTrade).taker === hex
    : (row as RowOf["orders" | "deposits" | "withdrawals"]).account === hex;

// One connection: { nodes, pageInfo { hasNextPage endCursor } }, each node checked.
const readConnection = <T>(data: Record<string, unknown>, name: string, read: (v: unknown, where: string) => T, first: number): Page<T> => {
  const conn = data[name];
  if (typeof conn !== "object" || conn === null || Array.isArray(conn)) throw new RowProblem(name, "is not a connection");
  const { nodes, pageInfo } = conn as { nodes?: unknown; pageInfo?: unknown };
  if (!Array.isArray(nodes)) throw new RowProblem(`${name}.nodes`, "is not a list");
  if (nodes.length > first) throw new RowProblem(`${name}.nodes`, `has more than the ${first} rows asked for`);
  if (typeof pageInfo !== "object" || pageInfo === null) throw new RowProblem(`${name}.pageInfo`, "is not an object");
  const { hasNextPage, endCursor } = pageInfo as { hasNextPage?: unknown; endCursor?: unknown };
  if (typeof hasNextPage !== "boolean") throw new RowProblem(`${name}.pageInfo.hasNextPage`, "is not true or false");
  if (endCursor !== null && endCursor !== undefined && (typeof endCursor !== "string" || endCursor === ""))
    throw new RowProblem(`${name}.pageInfo.endCursor`, "is not a cursor");
  const cursor = (endCursor as string | null | undefined) ?? null;
  if (hasNextPage && (cursor === null || nodes.length === 0)) throw new RowProblem(`${name}.pageInfo`, "says there is more but gives nowhere to resume");
  if (nodes.length > 0 && cursor === null) throw new RowProblem(`${name}.pageInfo.endCursor`, "is missing after rows");
  return { rows: nodes.map((n, i) => read(n, `${name}.nodes[${i}]`)), hasNextPage, endCursor: cursor };
};

export const createIndexerClient = (options: ClientOptions) => {
  const doFetch: FetchLike | undefined =
    options.fetch ?? (typeof fetch === "function" ? (fetch.bind(globalThis) as unknown as FetchLike) : undefined);
  const timeoutMs = clamp(options.timeoutMs, TIMEOUT_MS_DEFAULT, 120_000);
  const pageSize = clamp(options.pageSize, PAGE_SIZE_DEFAULT, PAGE_SIZE_MAX);
  const maxPages = clamp(options.maxPages, MAX_PAGES_DEFAULT, MAX_PAGES_LIMIT);
  const maxReplyBytes = clamp(options.maxReplyBytes, MAX_REPLY_BYTES, MAX_REPLY_BYTES);

  // One POST. Resolves to the checked `data`, or a classified failure.
  const request = async <T>(
    query: string,
    variables: Record<string, unknown>,
    read: (data: Record<string, unknown>) => T,
    signal?: AbortSignal
  ): Promise<Result<T>> => {
    if (!doFetch) return fail("network", "this browser has no fetch");
    if (signal?.aborted) return fail("aborted", "stopped before it started");
    const controller = new AbortController();
    let why: "timeout" | "aborted" | null = null;
    let stop: (reason: unknown) => void = () => undefined;
    const stopped = new Promise<never>((_, reject) => {
      stop = reject;
    });
    const abort = (reason: "timeout" | "aborted") => {
      if (why) return;
      why = reason;
      controller.abort();
      stop(new Error(reason));
    };
    const timer = setTimeout(() => abort("timeout"), timeoutMs);
    const onAbort = () => abort("aborted");
    signal?.addEventListener("abort", onAbort, { once: true });
    let status: number;
    let ok: boolean;
    let body: string;
    try {
      // Raced against the stop, so a transport that ignores its signal still ends on time.
      const response = await Promise.race([
        doFetch(options.url, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ query, variables }),
          signal: controller.signal,
          // No cookies or other credentials go to the indexer, and a redirect is refused: the
          // reply must come from the address the build names.
          credentials: "omit",
          redirect: "error",
        }),
        stopped,
      ]);
      status = response.status;
      ok = response.ok;
      body = await Promise.race([readCapped(response, maxReplyBytes), stopped]);
    } catch (error) {
      if (error instanceof TooLarge) return fail("malformed", `the reply is larger than ${maxReplyBytes} bytes`);
      if (why === "timeout") return fail("timeout", `no answer within ${timeoutMs} ms`);
      if (why === "aborted" || signal?.aborted) return fail("aborted", "stopped");
      return fail("network", short(error instanceof Error ? error.message : "the request failed"));
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      stopped.catch(() => undefined);
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(body);
    } catch {
      return ok ? fail("malformed", "the reply is not JSON") : fail("http", `HTTP ${status}`, status);
    }
    const reply = typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
    const errors = reply?.errors;
    const messages = Array.isArray(errors)
      ? errors.map((e) => (typeof e === "object" && e !== null && typeof (e as { message?: unknown }).message === "string" ? (e as { message: string }).message : "an error")).join("; ")
      : "";
    if (!ok) return fail("http", short(messages ? `HTTP ${status}: ${messages}` : `HTTP ${status}`), status);
    if (reply === null) return fail("malformed", "the reply is not an object");
    // Partial data beside errors is refused: a list with a hole is not shown as the list.
    if (errors !== undefined && errors !== null) return fail("graphql", short(messages || "the reply carries errors"));
    const data = reply.data;
    if (typeof data !== "object" || data === null || Array.isArray(data)) return fail("malformed", "the reply has no data");
    try {
      return { ok: true, value: read(data as Record<string, unknown>) };
    } catch (error) {
      if (error instanceof CollectionSourceChanged) return fail("deploymentChanged", error.message);
      return fail("malformed", short(error instanceof Error ? error.message : "a row is not as the contract says"));
    }
  };

  const health = (signal?: AbortSignal): Promise<Result<IndexerHealth>> =>
    request(HEALTH, {}, (data) => readHealth(data._metadata, "_metadata"), signal);

  const orderRecord = async (
    target: { genesis: string; account: string; market: string; id: string }, signal?: AbortSignal,
  ): Promise<Result<{ order: RowOf["orders"] | null; source: IndexerHealth }>> => {
    const key = accountHex(target.account);
    if (!key.ok || !isHex32(target.genesis) || !INDEXED_MARKET.test(target.market) || !historyHeight(target.id)) {
      return fail("malformed", "invalid past order reference");
    }
    const genesis = target.genesis.toLowerCase();
    const before = await health(signal);
    if (!before.ok) return before;
    if (before.value.genesisHash !== genesis) return fail("wrongChain", "the order index did not confirm the selected chain");
    if (!before.value.deployment || before.value.deployment === "[]") return fail("malformed", "unidentified order index");
    return request(ORDER_RECORD, { account: key.hex, market: target.market, id: target.id }, data => {
      const source = readHealth(data._metadata, "_metadata");
      if (source.genesisHash !== genesis || source.deployment !== before.value.deployment ||
          BigInt(source.lastProcessedHeight) < BigInt(before.value.lastProcessedHeight)) {
        throw new CollectionSourceChanged("the order index changed during the lookup");
      }
      const page = readConnection(data, "venueOrders", readOrder, 2);
      if (page.rows.some(row => row.account !== key.hex || row.id !== target.id || row.market !== target.market)) {
        throw new RowProblem("venueOrders", "the reply does not match the order reference");
      }
      const [order, prior] = page.rows;
      if ((page.hasNextPage && !prior) || (prior && (BigInt(prior.snapshotId) >= BigInt(order.snapshotId) ||
          prior.tsMs > order.tsMs || BigInt(prior.filledLots) > BigInt(order.filledLots) || prior.side !== order.side ||
          prior.type !== order.type || prior.price !== order.price || prior.lots !== order.lots))) {
        throw new RowProblem("venueOrders", "inconsistent order revisions");
      }
      return { order: order ?? null, source };
    }, signal);
  };

  const collectionRecord = async (target: CollectionTarget, signal?: AbortSignal): Promise<Result<RowOf["withdrawals"] | null>> => {
    const key = accountHex(target.account);
    if (!key.ok || !Number.isSafeInteger(target.snapshotId) || target.snapshotId < 0 ||
        !Number.isInteger(target.index) || target.index < 0 || target.index > 0x7fff_ffff) {
      return fail("malformed", "invalid collection reference or account");
    }
    const genesis = target.genesis.toLowerCase();
    const source = await health(signal);
    if (!source.ok) return source;
    if (source.value.genesisHash !== genesis) return fail("wrongChain", "the collection source did not confirm the selected chain");
    const variables = { account: key.hex, snapshotId: String(target.snapshotId), index: target.index };
    const found = await request(COLLECTION_RECORD, variables, data => ({
      network: readHealth(data._metadata, "_metadata").genesisHash,
      page: readConnection(data, "venueWithdrawals", readWithdrawal, 1),
    }), signal);
    if (!found.ok) return found;
    if (found.value.network !== genesis) return fail("wrongChain", "the collection reply did not confirm the selected chain");
    const { rows, hasNextPage } = found.value.page;
    const row = rows[0];
    if (hasNextPage || (row && (row.account !== key.hex || row.snapshotId !== variables.snapshotId ||
        row.index !== target.index || row.asset !== target.asset || row.amount !== target.amount))) {
      return fail("malformed", "the collection reply does not match the requested withdrawal");
    }
    return { ok: true, value: row ?? null };
  };

  // One page of an account's list, after `after` (null for the first).
  const page = async <K extends HistoryKind>(
    kind: K,
    account: string,
    after: string | null,
    signal?: AbortSignal,
    collectionGenesis?: string,
    collectionDeployment?: string | null,
    range?: HistoryRange,
    newestFirst = false
  ): Promise<Result<Page<RowOf[K]>>> => {
    const key = accountHex(account);
    if (!key.ok) return fail("malformed", `the account is ${key.problem}`);
    if (range && (!supportsRange(kind) || !validHistoryRange(range))) return fail("malformed", "invalid history date range");
    const dates = range && { fromMs: String(range.fromMs), throughMs: String(range.throughMs) };
    const query = range ? (kind === "orders" ? ORDER_RANGE : TRADE_RANGE)
      : newestFirst ? NEWEST_QUERY[kind as keyof typeof NEWEST_QUERY] : MY_QUERY[kind];
    return request(query, { account: key.hex, after, first: pageSize, ...dates }, (data) => {
      const source = collectionGenesis === undefined ? undefined : readHealth(data._metadata, "_metadata");
      if (source) {
        if (source.genesisHash !== collectionGenesis) throw new RowProblem("_metadata.genesisHash", "does not match the collection network");
        if (collectionDeployment !== undefined && source.deployment !== collectionDeployment) {
          throw new CollectionSourceChanged("the collection page came from another deployment");
        }
      }
      const got = readConnection(data, CONNECTION[kind], READERS[kind], pageSize);
      // An indexer that ignored the filter would show someone else's rows as this account's.
      got.rows.forEach((row, i) => {
        if (range && (!("tsMs" in row) || row.tsMs < range.fromMs || row.tsMs > range.throughMs)) {
          throw new RowProblem(`${CONNECTION[kind]}.tsMs`, "is outside the requested dates");
        }
        if (!belongsTo(kind, row, key.hex)) throw new RowProblem(`${CONNECTION[kind]}.nodes[${i}]`, "is another account's");
      });
      return source ? { ...got, source } : got;
    }, signal);
  };

  // Pages after `after`, up to the page budget. Rows must arrive in the list's order (`newestFirst`
  // turns it round), after `since`
  // (the position the cache stands at); an indexer that goes backwards is refused as malformed.
  const pages = async <K extends HistoryKind>(
    kind: K,
    account: string,
    after: string | null,
    since: Position | null,
    signal?: AbortSignal,
    collectionGenesis?: string,
    collectionDeployment?: string | null,
    range?: HistoryRange,
    newestFirst = false
  ): Promise<Collected<RowOf[K]>> => {
    const rows: RowOf[K][] = [];
    let cursor = after;
    const seenCursors = new Set([after]);
    let last = since;
    let source: IndexerHealth | undefined;
    let count = 0;
    while (count < maxPages) {
      const result = await page(kind, account, cursor, signal, collectionGenesis, collectionDeployment, range, newestFirst);
      if (!result.ok) return { rows, endCursor: cursor, hasMore: true, pages: count, error: result.error };
      const got = result.value;
      for (let i = 0; i < got.rows.length; i++) {
        const position = positionOf(kind, got.rows[i]);
        if (last !== null && !(newestFirst ? follows(position, last) : follows(last, position))) {
          return { rows, endCursor: cursor, hasMore: true, pages: count, error: { kind: "malformed", detail: `${CONNECTION[kind]}.nodes[${i}] is out of order` } };
        }
        last = position;
      }
      if (got.rows.length > 0 && seenCursors.has(got.endCursor)) {
        return { rows, endCursor: cursor, hasMore: true, pages: count, error: { kind: "malformed", detail: `${CONNECTION[kind]}.pageInfo.endCursor did not move` } };
      }
      source = got.source;
      rows.push(...got.rows);
      count += 1;
      // An empty last page keeps the cursor it was asked from.
      if (got.rows.length > 0) {
        cursor = got.endCursor;
        seenCursors.add(cursor);
      }
      if (!got.hasNextPage) return { rows, endCursor: cursor, hasMore: false, pages: count, error: null, ...(source && { source }) };
    }
    return { rows, endCursor: cursor, hasMore: true, pages: count, error: null, ...(source && { source }) };
  };

  const accountPages = async <K extends HistoryKind>(kind: K, account: string, genesis: string, after: string | null, since: Position | null,
    { signal, previousDeployment, range, newestFirst = false }: AccountRead = {}): Promise<Collected<RowOf[K]> & { deployment: string | null }> => {
    const expected = genesis.toLowerCase();
    const unread = { rows: [], endCursor: after, hasMore: true, pages: 0, deployment: null };
    if (supportsRange(kind) ? newestFirst || !validHistoryRange(range) : range !== undefined) {
      return { ...unread, error: fail("malformed", "invalid history date range").error };
    }
    const source = await health(signal);
    if (!source.ok) return { ...unread, error: source.error };
    if (source.value.genesisHash !== expected) {
      return { ...unread, error: fail("wrongChain", "the collection source did not confirm the selected chain").error };
    }
    const deployment = source.value.deployment;
    if (range && (!deployment || deployment === "[]")) {
      return { ...unread, error: fail("malformed", "the index did not identify its deployment").error };
    }
    if (previousDeployment !== undefined && previousDeployment !== deployment) {
      return { ...unread, error: fail("deploymentChanged", "the collection source changed since the previous page").error };
    }
    return { ...await pages(kind, account, after, since, signal, expected, deployment, range, newestFirst), deployment };
  };

  const transferPages = <K extends "deposits" | "withdrawals">(kind: K, account: string, genesis: string, after: string | null,
    since: Position | null, signal?: AbortSignal, previousDeployment?: string | null) =>
    accountPages(kind, account, genesis, after, since, { signal, previousDeployment });

  const collectionPages = (account: string, genesis: string, after: string | null, since: Position | null,
    signal?: AbortSignal, previousDeployment?: string | null) =>
    transferPages("withdrawals", account, genesis, after, since, signal, previousDeployment);

  // Every revoked snapshot's id, read in full on each refresh (revokes are rare and permanent). A
  // failure is returned as such: the caller then shows nothing as proven, never as unrevoked.
  const SNAPSHOT_ID = /^(0|[1-9][0-9]*)$/;
  const readSnapshotId = (v: unknown, where: string): string => {
    const id = typeof v === "object" && v !== null ? (v as { id?: unknown }).id : undefined;
    if (typeof id !== "string" || !SNAPSHOT_ID.test(id)) throw new RowProblem(where, "is not a snapshot id");
    return id;
  };
  const revokedSnapshots = async (signal?: AbortSignal, expected?: IndexerHealth): Promise<Result<Set<string>>> => {
    const ids = new Set<string>();
    const cursors = new Set<string>();
    let height: string | undefined;
    let after: string | null = null;
    for (let count = 0; count < MAX_PAGES_LIMIT; count++) {
      const result: Result<Page<string>> = await request(REVOKED_SNAPSHOTS, { after, first: pageSize }, data => {
        if (expected) {
          const source = readHealth(data._metadata, "_metadata");
          if (!source.genesisHash || source.genesisHash !== expected.genesisHash ||
              !source.deployment || source.deployment === "[]" || source.deployment !== expected.deployment) {
            throw new CollectionSourceChanged("the withdrawn records came from an unidentified or different source");
          }
          if (BigInt(source.lastProcessedHeight) < BigInt(expected.lastProcessedHeight) ||
              (height !== undefined && height !== source.lastProcessedHeight)) {
            throw new RowProblem("_metadata.lastProcessedHeight", "does not cover a stable withdrawn list");
          }
          height = source.lastProcessedHeight;
        }
        return readConnection(data, "venueSnapshots", readSnapshotId, pageSize);
      }, signal);
      if (!result.ok) return result;
      const { rows, endCursor, hasNextPage }: Page<string> = result.value;
      if (rows.length && endCursor && cursors.has(endCursor)) return fail("malformed", "repeated withdrawn snapshot cursor");
      for (const id of rows) {
        if (ids.has(id)) return fail("malformed", "repeated withdrawn snapshot id");
        ids.add(id);
      }
      if (!hasNextPage) return { ok: true, value: ids };
      after = endCursor;
      if (after) cursors.add(after);
    }
    return fail("malformed", "more revoked snapshots than the page budget");
  };

  // A market's trades since a time, for candles: one page after `after`.
  const marketTrades = (market: string, fromMs: number, after: string | null, signal?: AbortSignal): Promise<Result<Page<IndexedTrade>>> => {
    if (!Number.isSafeInteger(fromMs) || fromMs < 0) return Promise.resolve(fail("malformed", "the start time is not a time"));
    return request(MARKET_TRADES, { market, fromMs: String(fromMs), after, first: pageSize }, (data) => {
      const got = readConnection(data, "venueTrades", readTrade, pageSize);
      got.rows.forEach((row, i) => {
        if (row.market !== market) throw new RowProblem(`venueTrades.nodes[${i}].market`, "is another market");
        if (row.tsMs < fromMs) throw new RowProblem(`venueTrades.nodes[${i}].tsMs`, "is before the start time");
      });
      return got;
    }, signal);
  };

  return { health, orderRecord, collectionRecord, collectionPages, transferPages, accountPages, page, pages, marketTrades, revokedSnapshots, pageSize, maxPages, timeoutMs };
};

export type IndexerClient = ReturnType<typeof createIndexerClient>;
