import { describe, expect, it, vi } from "vitest";

import {
  LIST_VERSION,
  withRevocations,
  clearHistory,
  listKey,
  memoryStorage,
  mergeRows,
  readList,
  readStored,
  refreshList,
  resilientStorage,
  type HistoryStorage,
  type StoredList,
} from "./cache";
import type { Collected } from "./client";
import myOrders from "./fixtures/myOrders.json";
import tradesPage1 from "./fixtures/myTrades.page1.json";
import tradesPage2 from "./fixtures/myTrades.page2.json";
import myWithdrawals from "./fixtures/myWithdrawals.json";
import myDeposits from "./fixtures/myDeposits.json";
import type { Position } from "./order";
import { readDeposit, readOrder, readTrade, readWithdrawal } from "./rows";
import type { HistoryKind, IndexedOrder, IndexedTrade, RowOf } from "./types";

const GENESIS = "0xf6e25502c425ac7995b8910fbc038813faa8d68277567cde98c61cc94ce02bf7";
const OTHER_GENESIS = "0x" + "11".repeat(32);
const ALICE = "0xd43593c715fdd31c61141abd04a99fd6822c8558854ccde39a5684e7a56da27d";
const BOB = "0x8eaf04151687736326c9fea17e25fc5287613693c912909cb226aa4794f26a48";

const [T1, T2] = tradesPage1.data.venueTrades.nodes.map((n, i) => readTrade(n, `t${i}`));
const T3 = readTrade(tradesPage2.data.venueTrades.nodes[0], "t3");
const ORDERS = myOrders.data.venueOrders.nodes.map((n, i) => readOrder(n, `o${i}`));
const DEPOSITS = myDeposits.data.venueDeposits.nodes.map((n, i) => readDeposit(n, `d${i}`));

const done = <T>(rows: T[], endCursor: string | null, extra: Partial<Collected<T>> = {}): Collected<T> => ({
  rows,
  endCursor,
  hasMore: false,
  pages: 1,
  error: null,
  ...extra,
});

// A pages() stand-in that answers in turn and records what it was asked.
const script = <K extends HistoryKind>(...answers: Collected<RowOf[K]>[]) => {
  const asked: { after: string | null; since: Position | null; account: string }[] = [];
  const pages = async (_kind: K, account: string, after: string | null, since: Position | null) => {
    asked.push({ after, since, account });
    const next = answers.shift();
    if (!next) throw new Error("no more scripted answers");
    return next;
  };
  return { pages, asked };
};

let clock = 1_000_000;
const CHAIN_OK = { genesisHash: GENESIS, deployment: '[["1","QmA"]]' };
const deps = (storage = resilientStorage(memoryStorage())) => ({ storage, now: () => clock, chain: CHAIN_OK });

it("marks withdrawn snapshot rows without changing the source results or hiding an existing mark", () => {
  const flagged = { ...ORDERS[1], revoked: true };
  expect(withRevocations("orders", [ORDERS[0], flagged], new Set([ORDERS[0].snapshotId])))
    .toEqual([{ ...ORDERS[0], revoked: true }, flagged]);
  expect(withRevocations("trades", [T1], new Set([T1.snapshotId]))).toEqual([{ ...T1, revoked: true }]);
  expect(ORDERS[0].revoked).toBe(false);
  expect(T1.revoked).toBe(false);
});

describe("keys", () => {
  it("one list per chain, account and kind, whatever the hex case", () => {
    expect(listKey(GENESIS, ALICE, "trades")).toBe(`${GENESIS}|${ALICE}|trades`);
    expect(listKey(GENESIS.toUpperCase().replace("0X", "0x"), ALICE.toUpperCase().replace("0X", "0x"), "orders")).toBe(`${GENESIS}|${ALICE}|orders`);
  });

  it.each([["5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY", GENESIS], [ALICE, "0x12"], ["", ""]])("refuses %s on %s", (account, genesis) => {
    expect(listKey(genesis, account, "trades")).toBeNull();
  });
});

describe("refresh", () => {
  it("first refresh reads from the start; the next asks only after the stored cursor and position", async () => {
    const d = deps();
    const s = script<"trades">(done([T1, T2], "c1"), done([T3], "c2"));
    const first = await refreshList({ ...d, pages: s.pages }, { genesis: GENESIS, account: ALICE, kind: "trades" });
    expect(first).toMatchObject({ refreshedAt: clock, ageMs: 0, complete: true, error: null, storage: { kind: "indexeddb" } });
    expect(first.rows.map((r) => r.id)).toEqual([T1.id, T2.id]);
    clock += 60_000;
    const second = await refreshList({ ...d, pages: s.pages }, { genesis: GENESIS, account: ALICE, kind: "trades" });
    expect(s.asked).toEqual([
      { after: null, since: null, account: ALICE },
      // For trades the position is the log position, never the block.
      { after: "c1", since: { kind: "trades", seq: "101", fill: 1 }, account: ALICE },
    ]);
    expect(second.rows.map((r) => r.id)).toEqual([T1.id, T2.id, T3.id]);
    expect(second.refreshedAt).toBe(clock);
  });

  it("dedupes by id: rows seen again are not doubled", async () => {
    const d = deps();
    const s = script<"trades">(done([T1, T2], "c1"), done([T2, T3], "c2"));
    await refreshList({ ...d, pages: s.pages }, { genesis: GENESIS, account: ALICE, kind: "trades" });
    const again = await refreshList({ ...d, pages: s.pages }, { genesis: GENESIS, account: ALICE, kind: "trades" });
    expect(again.rows.map((r) => r.id)).toEqual([T1.id, T2.id, T3.id]);
  });

  it("for orders the newest row per id wins, whichever order they arrive in", async () => {
    const resting = ORDERS.find((o) => o.id === "99")!;
    const filled: IndexedOrder = { ...resting, snapshotId: "13", outcome: "filled", filledLots: "30", tsMs: resting.tsMs + 5_000 };
    expect(mergeRows("orders", [resting], [filled]).map((o) => o.outcome)).toEqual(["filled"]);
    // An older row arriving late does not overwrite the newer one.
    expect(mergeRows("orders", [filled], [resting]).map((o) => o.outcome)).toEqual(["filled"]);
    // Same time: the later snapshot wins.
    const sameTime = { ...resting, snapshotId: "14", outcome: "closed" as const };
    expect(mergeRows("orders", [resting], [sameTime])[0].outcome).toBe("closed");
  });

  it("keeps each kind sorted the way INDEXER.md orders it", () => {
    expect(mergeRows("trades", [T3], [T2, T1]).map((t) => t.id)).toEqual([T1.id, T2.id, T3.id]);
    expect(mergeRows("deposits", [DEPOSITS[1]], [DEPOSITS[0]]).map((t) => t.id)).toEqual(["4790-3", "4801-7"]);
    // Block 10 sorts after block 9, by number, not by text.
    const d9 = { ...DEPOSITS[0], id: "9-0", blockNumber: "9" };
    const d10 = { ...DEPOSITS[0], id: "10-0", blockNumber: "10" };
    expect(mergeRows("deposits", [d10], [d9]).map((d) => d.id)).toEqual(["9-0", "10-0"]);
  });

  it("a failure keeps the cached rows and their time, and says why", async () => {
    const d = deps();
    const s = script<"trades">(done([T1], "c0"), done([], null, { hasMore: true, pages: 0, error: { kind: "network", detail: "offline" } }));
    await refreshList({ ...d, pages: s.pages }, { genesis: GENESIS, account: ALICE, kind: "trades" });
    const when = clock;
    clock += 30_000;
    const failed = await refreshList({ ...d, pages: s.pages }, { genesis: GENESIS, account: ALICE, kind: "trades" });
    expect(failed).toMatchObject({ refreshedAt: when, ageMs: 30_000, complete: false, error: { kind: "network" } });
    expect(failed.rows.map((r) => r.id)).toEqual([T1.id]);
  });

  it("rows gathered before a failure are kept and the cursor moves past them, but the time does not", async () => {
    const d = deps();
    const s = script<"trades">(
      done([T1], "c0", { hasMore: true, error: { kind: "timeout", detail: "slow" } }),
      done([T2, T3], "c2")
    );
    const partial = await refreshList({ ...d, pages: s.pages }, { genesis: GENESIS, account: ALICE, kind: "trades" });
    expect(partial).toMatchObject({ refreshedAt: null, ageMs: null, complete: false, error: { kind: "timeout" } });
    expect(partial.rows).toHaveLength(1);
    const rest = await refreshList({ ...d, pages: s.pages }, { genesis: GENESIS, account: ALICE, kind: "trades" });
    expect(s.asked[1].after).toBe("c0");
    expect(rest.rows).toHaveLength(3);
    expect(rest.complete).toBe(true);
  });

  it("a page budget reached is a success that is not complete", async () => {
    const s = script<"trades">(done([T1, T2], "c1", { hasMore: true, pages: 20 }));
    const got = await refreshList({ ...deps(), pages: s.pages }, { genesis: GENESIS, account: ALICE, kind: "trades" });
    expect(got).toMatchObject({ complete: false, refreshedAt: clock, error: null });
  });

  it("no indexer configured: what the browser has, and why nothing newer", async () => {
    const got = await refreshList({ ...deps(), pages: null }, { genesis: GENESIS, account: ALICE, kind: "deposits" });
    expect(got).toMatchObject({ rows: [], refreshedAt: null, error: { kind: "notConfigured" } });
  });

  it("an account that is not a hex key is refused without asking", async () => {
    const s = script<"trades">();
    const got = await refreshList({ ...deps(), pages: s.pages }, { genesis: GENESIS, account: "5Grwva", kind: "trades" });
    expect(got.error?.kind).toBe("malformed");
    expect(s.asked).toEqual([]);
  });

  it("chains and accounts never share rows", async () => {
    const d = deps();
    await refreshList({ ...d, pages: script<"trades">(done([T1], "c0")).pages }, { genesis: GENESIS, account: ALICE, kind: "trades" });
    expect((await readList(d, { genesis: OTHER_GENESIS, account: ALICE, kind: "trades" })).rows).toEqual([]);
    expect((await readList(d, { genesis: GENESIS, account: BOB, kind: "trades" })).rows).toEqual([]);
    expect((await readList(d, { genesis: GENESIS, account: ALICE, kind: "orders" })).rows).toEqual([]);
    expect((await readList(d, { genesis: GENESIS, account: ALICE, kind: "trades" })).rows).toHaveLength(1);
  });
});

describe("stored lists", () => {
  const good = { version: LIST_VERSION, kind: "trades", rows: [T1], cursor: "c0", position: { kind: "trades", seq: "100", fill: 0 }, refreshedAt: 5, complete: true, deployment: null };

  it("reads a good one", () => {
    expect(readStored("trades", good)).toEqual(good);
  });

  it("a damaged row drops the list instead of making the refresh throw", async () => {
    const storage = resilientStorage(memoryStorage());
    await storage.put(listKey(GENESIS, ALICE, "trades")!, { ...good, rows: [{ ...T1, seq: 5 }] });
    const got = await refreshList({ storage, now: () => clock, chain: CHAIN_OK, pages: script<"trades">(done([T2], "c1")).pages }, { genesis: GENESIS, account: ALICE, kind: "trades" });
    expect(got.rows.map((r) => r.id)).toEqual([T2.id]);
  });

  it.each([
    ["nothing", undefined],
    ["an older version", { ...good, version: 0 }],
    ["another kind", { ...good, kind: "orders" }],
    ["rows not a list", { ...good, rows: {} }],
    ["a cursor without its position", { ...good, position: null }],
    ["a position without its cursor", { ...good, cursor: null }],
    ["a position of another kind", { ...good, position: { kind: "orders", snapshotId: "1", id: "1" } }],
    ["a position missing its seq", { ...good, position: { kind: "trades", fill: 0 } }],
    ["a position with a number seq", { ...good, position: { kind: "trades", seq: 100, fill: 0 } }],
    ["a deployment that is not text", { ...good, deployment: 5 }],
    ["a bad time", { ...good, refreshedAt: "yesterday" }],
    ["a row without its sort keys", { ...good, rows: [{ ...T1, seq: undefined }] }],
    ["a row that is not an object", { ...good, rows: [T1, null] }],
  ])("drops %s and starts again, which loses nothing", (_, value) => {
    const got = readStored("trades", value);
    expect(got).toMatchObject({ rows: [], cursor: null, position: null, refreshedAt: null, complete: false });
  });
});

describe("storage that fails", () => {
  const throwing = (): HistoryStorage => ({
    get: () => Promise.reject(new DOMException("QuotaExceededError")),
    put: () => Promise.reject(new DOMException("QuotaExceededError")),
    removePrefix: () => Promise.reject(new DOMException("InvalidStateError")),
  });

  it("falls back to memory for the session and says so", async () => {
    const storage = resilientStorage(throwing());
    expect(storage.mode()).toEqual({ kind: "indexeddb" });
    const got = await refreshList({ storage, now: () => clock, chain: CHAIN_OK, pages: script<"trades">(done([T1], "c0")).pages }, { genesis: GENESIS, account: ALICE, kind: "trades" });
    expect(got.storage).toEqual({ kind: "memory", reason: "failed" });
    expect(got.rows).toHaveLength(1);
    // The memory copy serves the next read.
    expect((await readList({ storage, now: () => clock }, { genesis: GENESIS, account: ALICE, kind: "trades" })).rows).toHaveLength(1);
  });

  it("a write that fails after a good read also falls back, keeping the refresh", async () => {
    const primary = memoryStorage();
    const flaky: HistoryStorage = { ...primary, put: vi.fn(() => Promise.reject(new Error("quota"))) };
    const storage = resilientStorage(flaky);
    const got = await refreshList({ storage, now: () => clock, chain: CHAIN_OK, pages: script<"trades">(done([T1], "c0")).pages }, { genesis: GENESIS, account: ALICE, kind: "trades" });
    expect(got.storage).toEqual({ kind: "memory", reason: "failed" });
    expect(got.rows).toHaveLength(1);
  });

  it("no IndexedDB at all is memory from the start", () => {
    expect(resilientStorage(null).mode()).toEqual({ kind: "memory", reason: "unavailable" });
    expect(resilientStorage(null, "failed").mode()).toEqual({ kind: "memory", reason: "failed" });
  });
});

describe("clearing", () => {
  const fill = async (storage: HistoryStorage) => {
    for (const [g, a] of [[GENESIS, ALICE], [GENESIS, BOB], [OTHER_GENESIS, ALICE]]) {
      await storage.put(listKey(g, a, "trades")!, { any: 1 });
      await storage.put(listKey(g, a, "orders")!, { any: 1 });
    }
  };
  const has = async (storage: HistoryStorage) =>
    Promise.all([[GENESIS, ALICE], [GENESIS, BOB], [OTHER_GENESIS, ALICE]].map(async ([g, a]) => (await storage.get(listKey(g, a, "trades")!)) !== undefined));

  it("one account on one chain", async () => {
    const storage = memoryStorage();
    await fill(storage);
    await clearHistory(storage, { genesis: GENESIS, account: ALICE.toUpperCase().replace("0X", "0x") });
    expect(await has(storage)).toEqual([false, true, true]);
    expect(await storage.get(listKey(GENESIS, ALICE, "orders")!)).toBeUndefined();
  });

  it("one chain, or everything", async () => {
    const storage = memoryStorage();
    await fill(storage);
    await clearHistory(storage, { genesis: GENESIS });
    expect(await has(storage)).toEqual([false, false, true]);
    await clearHistory(storage);
    expect(await has(storage)).toEqual([false, false, false]);
  });

  it("loses nothing: the next refresh rebuilds the list from the start", async () => {
    const d = deps();
    const s = script<"trades">(done([T1, T2], "c1"), done([T1, T2], "c1"));
    await refreshList({ ...d, pages: s.pages }, { genesis: GENESIS, account: ALICE, kind: "trades" });
    await clearHistory(d.storage, { genesis: GENESIS, account: ALICE });
    const rebuilt = await refreshList({ ...d, pages: s.pages }, { genesis: GENESIS, account: ALICE, kind: "trades" });
    expect(s.asked[1]).toEqual({ after: null, since: null, account: ALICE });
    expect(rebuilt.rows.map((r: IndexedTrade) => r.id)).toEqual([T1.id, T2.id]);
  });
});

describe("the indexer's chain and deployment", () => {
  it("stores nothing from an indexer that serves another chain or does not say", async () => {
    for (const chain of [{ genesisHash: OTHER_GENESIS, deployment: null }, { genesisHash: null, deployment: null }, null]) {
      const d = deps();
      const s = script<"trades">(done([T1], "c0"));
      const got = await refreshList({ ...d, chain, pages: s.pages }, { genesis: GENESIS, account: ALICE, kind: "trades" });
      expect(got.rows).toEqual([]);
      expect(got.error?.kind).toBe(chain?.genesisHash === OTHER_GENESIS ? "wrongChain" : "chainUnverified");
      expect(s.asked).toEqual([]);
      expect((await readList(d, { genesis: GENESIS, account: ALICE, kind: "trades" })).rows).toEqual([]);
    }
    // The twin: the same chain, in another hex case, is read and stored.
    const d = deps();
    const got = await refreshList(
      { ...d, chain: { genesisHash: GENESIS.toUpperCase().replace("0X", "0x"), deployment: null }, pages: script<"trades">(done([T1], "c0")).pages },
      { genesis: GENESIS, account: ALICE, kind: "trades" }
    );
    expect(got.rows.map((r) => r.id)).toEqual([T1.id]);
  });

  it("reads a list again from the start when the indexer was redeployed", async () => {
    const d = deps();
    await refreshList({ ...d, pages: script<"trades">(done([T1], "c0")).pages }, { genesis: GENESIS, account: ALICE, kind: "trades" });
    const s = script<"trades">(done([T2], "n0"));
    const got = await refreshList({ ...d, chain: { genesisHash: GENESIS, deployment: '[["1","QmB"]]' }, pages: s.pages }, { genesis: GENESIS, account: ALICE, kind: "trades" });
    expect(s.asked[0]).toMatchObject({ after: null, since: null });
    expect(got.rows.map((r) => r.id)).toEqual([T2.id]);
    // The twin: the same deployment resumes after the cursor.
    const s2 = script<"trades">(done([], null));
    await refreshList({ ...d, chain: { genesisHash: GENESIS, deployment: '[["1","QmB"]]' }, pages: s2.pages }, { genesis: GENESIS, account: ALICE, kind: "trades" });
    expect(s2.asked[0].after).toBe("n0");
  });

  it("a refused cursor is read once from the start instead of blocking the list", async () => {
    const d = deps();
    await refreshList({ ...d, pages: script<"trades">(done([T1], "c0")).pages }, { genesis: GENESIS, account: ALICE, kind: "trades" });
    const refused = done<IndexedTrade>([], null, { error: { kind: "graphql", detail: "invalid cursor" } });
    const s = script<"trades">(refused, done([T1, T2], "c2"));
    const got = await refreshList({ ...d, pages: s.pages }, { genesis: GENESIS, account: ALICE, kind: "trades" });
    expect(s.asked.map((a) => a.after)).toEqual(["c0", null]);
    expect(got.error).toBeNull();
    expect(got.rows.map((r) => r.id)).toEqual([T1.id, T2.id]);
    // The twin: a network failure is not a refused cursor, so no restart.
    const s2 = script<"trades">(done<IndexedTrade>([], null, { error: { kind: "network", detail: "down" } }));
    const failed = await refreshList({ ...d, pages: s2.pages }, { genesis: GENESIS, account: ALICE, kind: "trades" });
    expect(s2.asked).toHaveLength(1);
    expect(failed.error?.kind).toBe("network");
  });
});

describe("clearing after a failover", () => {
  it("clears the browser's store as well as the memory copy", async () => {
    const primary = memoryStorage();
    let failing = false;
    const flaky: HistoryStorage = {
      get: (k) => (failing ? Promise.reject(new Error("quota")) : primary.get(k)),
      put: (k, v) => (failing ? Promise.reject(new Error("quota")) : primary.put(k, v)),
      removePrefix: (p) => primary.removePrefix(p),
    };
    const storage = resilientStorage(flaky);
    await storage.put(listKey(GENESIS, ALICE, "trades")!, { anything: true });
    failing = true;
    await storage.get("x");
    expect(storage.mode()).toEqual({ kind: "memory", reason: "failed" });
    await clearHistory(storage, { genesis: GENESIS });
    expect(await primary.get(listKey(GENESIS, ALICE, "trades")!)).toBeUndefined();
  });
});

describe("orders page by snapshot", () => {
  it("a stored order position names its snapshot, and one without it is dropped", async () => {
    const { isPosition, follows } = await import("./order");
    expect(isPosition("orders", { kind: "orders", snapshotId: "7", id: "100" })).toBe(true);
    expect(isPosition("orders", { kind: "orders", tsMs: 1, id: "100" })).toBe(false);
    // A later snapshot follows; an earlier one does not, whatever the times.
    expect(follows({ kind: "orders", snapshotId: "7", id: "100" }, { kind: "orders", snapshotId: "8", id: "9" })).toBe(true);
    expect(follows({ kind: "orders", snapshotId: "7", id: "100" }, { kind: "orders", snapshotId: "7", id: "9" })).toBe(true);
    expect(follows({ kind: "orders", snapshotId: "8", id: "1" }, { kind: "orders", snapshotId: "7", id: "2" })).toBe(false);
  });
});

describe("a revoke that lands after the cursor passed the row (PR #38 review)", () => {
  it("marks cached trades and orders of a revoked snapshot, and never calls them proven", async () => {
    const { mergeTrades, fromWireTrade } = await import("./merge");
    const d = deps();
    // First refresh: T1 is cached from its snapshot, not revoked, revocations checked.
    await refreshList({ ...d, revoked: new Set<string>(), pages: script<"trades">(done([T1], "c0")).pages }, { genesis: GENESIS, account: ALICE, kind: "trades" });
    // Later the snapshot is revoked. The cursor is past T1, so no row comes again.
    const later = await refreshList(
      { ...d, revoked: new Set([T1.snapshotId]), pages: script<"trades">(done([], null)).pages },
      { genesis: GENESIS, account: ALICE, kind: "trades" }
    );
    expect(later.revocationsChecked).toBe(true);
    expect(later.rows[0]).toMatchObject({ id: T1.id, revoked: true });
    const merged = mergeTrades([], later.rows, fromWireTrade, { revocationsChecked: later.revocationsChecked });
    expect(merged.rows[0]).toMatchObject({ id: T1.id, proven: false });
    // It stays marked in the browser's store too.
    expect((await readList(d, { genesis: GENESIS, account: ALICE, kind: "trades" })).rows[0].revoked).toBe(true);

    const o = ORDERS[0];
    await refreshList({ ...d, revoked: new Set<string>(), pages: script<"orders">(done([o], "o0")).pages }, { genesis: GENESIS, account: ALICE, kind: "orders" });
    const orders = await refreshList(
      { ...d, revoked: new Set([o.snapshotId]), pages: script<"orders">(done([], null)).pages },
      { genesis: GENESIS, account: ALICE, kind: "orders" }
    );
    expect(orders.rows.find((r) => r.id === o.id)?.revoked).toBe(true);
  });

  it("without a read of the revoked snapshots, nothing is proven, and stored marks stay", async () => {
    const { mergeTrades, fromWireTrade } = await import("./merge");
    const d = deps();
    await refreshList({ ...d, revoked: new Set([T1.snapshotId]), pages: script<"trades">(done([T1], "c0")).pages }, { genesis: GENESIS, account: ALICE, kind: "trades" });
    const unread = await refreshList({ ...d, revoked: null, pages: script<"trades">(done([], null)).pages }, { genesis: GENESIS, account: ALICE, kind: "trades" });
    expect(unread.revocationsChecked).toBe(false);
    // A revoke is never undone by a failed read.
    expect(unread.rows[0].revoked).toBe(true);
    const merged = mergeTrades([], [{ ...T2, revoked: false }], fromWireTrade, { revocationsChecked: false });
    expect(merged.rows[0]).toMatchObject({ proven: false });
    // A refreshed revocation list alone cannot prove the file or its fill.
    expect(mergeTrades([], [{ ...T2, revoked: false }], fromWireTrade, { revocationsChecked: true }).rows[0]).toMatchObject({ proven: false });
  });
});

describe.each(["deposits", "withdrawals"] as const)("rebuilding %s after a rejected cursor", (kind) => {
  const original = kind === "deposits" ? DEPOSITS[0] : readWithdrawal(myWithdrawals.data.venueWithdrawals.nodes[0], "withdrawal");
  const replacement = kind === "deposits" ? DEPOSITS[1] : { ...readWithdrawal(myWithdrawals.data.venueWithdrawals.nodes[0], "withdrawal"), id: "13-0", snapshotId: "13" };
  const args = { kind, account: ALICE, genesis: GENESIS };
  const refused = done<typeof original>([], null, { error: { kind: "graphql", detail: "cursor rejected" } });
  const offline = { kind: "network", detail: "offline" } as const;
  it.each(["complete", "empty", "partial", "failed"])("keeps the right records when the reread is %s", async mode => {
    const d = deps();
    const failed = mode === "failed";
    const partial = mode === "partial";
    const received = failed || mode === "empty" ? [] : [replacement];
    const replay = done(received, received.length ? "new" : null, { error: failed || partial ? offline : null, hasMore: failed || partial });
    const s = script<typeof kind>(done([original], "old"), refused, replay, done([], null));
    await refreshList({ ...d, pages: s.pages }, args);
    const result = await refreshList({ ...d, pages: s.pages }, args);
    const expected = { rows: failed ? [original] : received, complete: !failed && !partial };
    expect(result).toMatchObject({ ...expected, error: failed || partial ? offline : null });
    expect(await readList(d, args)).toMatchObject(expected);
    await refreshList({ ...d, pages: s.pages }, args);
    expect(s.asked.map(call => call.after)).toEqual([null, "old", null, failed ? "old" : replay.endCursor]);
  });
});

describe.each(["deposits", "withdrawals"] as const)("stored %s evidence", kind => {
  const row = kind === "deposits" ? DEPOSITS[0] : readWithdrawal(myWithdrawals.data.venueWithdrawals.nodes[0], "w");
  const args = { genesis: GENESIS, account: ALICE.toUpperCase(), kind };
  it.each([
    ["calendar rollover", { timestamp: "2026-04-31T00:00:00Z", timeMs: Date.parse("2026-05-01T00:00:00Z") }],
    ["inconsistent milliseconds", { timeMs: row.timeMs + 1 }],
    ["another account", { account: BOB }],
    ["inconsistent reference", { id: "999-0" }],
    ["missing amount", { amount: null }],
    ["amount beyond u128", { amount: String(1n << 128n) }],
    ["invalid asset", { asset: "unknown" }],
    ["invalid transaction hash", { extrinsicHash: "0x1234" }],
    ...(kind === "withdrawals" ? [["invalid recipient", { recipient: "unknown" }]] as const : []),
  ] as const)("restarts a list with %s", async (_fault, damage) => {
    const d = deps();
    const key = listKey(GENESIS, ALICE, kind)!;
    const saved = { ...row, ...damage };
    await d.storage.put(key, { version: LIST_VERSION, kind, rows: [saved], cursor: "stale",
      position: { kind, blockNumber: row.blockNumber, id: row.id }, complete: true, refreshedAt: clock, deployment: CHAIN_OK.deployment });
    expect(await readList(d, args)).toMatchObject({ rows: [], complete: false, refreshedAt: null });
    const s = script<typeof kind>(done([row], "fresh"), done([], null));
    expect(await refreshList({ ...d, pages: s.pages }, args)).toMatchObject({ rows: [row], complete: true });
    expect(s.asked[0]).toMatchObject({ after: null, since: null });
    expect(await readList(d, args)).toMatchObject({ rows: [row], complete: true });
    await refreshList({ ...d, pages: s.pages }, args);
    expect(s.asked[1].after).toBe("fresh");
  });
});

describe.each(["orders", "trades"] as const)("saved %s evidence", kind => {
  const rows = kind === "orders" ? ORDERS : [T1, T2];
  const args = { genesis: GENESIS, account: ALICE.toUpperCase(), kind };
  const faults = kind === "orders" ? [
    ["another owner", { account: BOB }],
    ["a fill larger than the order", { filledLots: "21" }],
    ["a missing limit price", { price: null }],
  ] as const : [
    ["unrelated participants", { maker: BOB, taker: BOB }],
    ["a mismatched fill ID", { id: "101:97:100" }],
    ["a malformed fee", { makerFee: "1.5" }],
  ] as const;
  it.each([...faults, ["a negative timestamp", { tsMs: -1 }], ["an unknown revocation state", { revoked: null }]] as const)(
    "restarts the whole list after finding %s", async (_label, damage) => {
      const d = deps();
      const key = listKey(GENESIS, ALICE, kind)!;
      const s = script<typeof kind>(done(rows, "old"), done(rows, "new"), done([], null));
      await refreshList({ ...d, pages: s.pages }, args);
      const saved = await d.storage.get(key) as { rows: typeof rows };
      await d.storage.put(key, { ...saved, rows: [{ ...saved.rows[0], ...damage }, ...saved.rows.slice(1)] });
      expect(await readList(d, args)).toMatchObject({ rows: [], complete: false, refreshedAt: null });
      await refreshList({ ...d, pages: s.pages }, args);
      expect(s.asked[1]).toMatchObject({ after: null, since: null });
      expect(await readList(d, args)).toMatchObject({ rows, complete: true });
      await refreshList({ ...d, pages: s.pages }, args);
      expect(s.asked[2].after).toBe("new");
    });
});

describe.each(["deposits", "withdrawals"] as const)("saved %s traversal", kind => {
  const args = { kind, genesis: GENESIS, account: ALICE };
  const key = listKey(GENESIS, ALICE, kind)!;
  const previousBlock = "9007199254740992";
  const lastBlock = "9007199254740993";
  const send = readWithdrawal(myWithdrawals.data.venueWithdrawals.nodes[0], "send");
  const row = (blockNumber: string, index: number) => kind === "deposits"
    ? { ...DEPOSITS[0], blockNumber, id: `${blockNumber}-${index}` }
    : { ...send, blockNumber, index, id: `${send.snapshotId}-${index}` };
  const first = row(previousBlock, 1);
  const nine = row(lastBlock, 9);
  const ten = row(lastBlock, 10);
  // The indexer can send "10" before "9". The stored display order compares their numeric values.
  const fromIndexer = [first, ten, nine];
  const canonical = [first, nine, ten];
  const position = { kind, blockNumber: lastBlock, id: nine.id };
  type Saved = StoredList<typeof kind>;
  const faults: [string, Partial<Saved>][] = [
    ["a missing resume row", { rows: [first, ten] }],
    ["a resume point at an earlier block", { position: { kind, blockNumber: previousBlock, id: first.id } }],
    ["a resume ID from another block", { position: { ...position, id: first.id } }],
    ["a cursor left after all rows disappeared", { rows: [] }],
    ["rows left without a cursor", { cursor: null, position: null }],
    ["a repeated transfer", { rows: [first, nine, nine, ten] }],
    ["reversed records within the final block", { rows: fromIndexer }],
    ["a complete empty list with no successful read", { rows: [], position: null, cursor: null, refreshedAt: null }],
  ];
  if (kind === "withdrawals") faults.push(["a send ID repeated across blocks", {
    rows: [first, { ...first, blockNumber: lastBlock }, nine, ten],
  }]);

  it.each(faults)("reconstructs from the first page after finding %s", async (_label, damage) => {
    const d = deps();
    const s = script<typeof kind>(done(fromIndexer, "stale"), done([ten], "rebuilt"), done([], null));
    await refreshList({ ...d, pages: s.pages }, args);
    const saved = await d.storage.get(key) as Saved;
    await d.storage.put(key, { ...saved, ...damage });
    expect(await readList(d, args)).toMatchObject({ rows: [], complete: false, refreshedAt: null });
    const recovered = await refreshList({ ...d, pages: s.pages }, args);
    expect(recovered).toMatchObject({ rows: [ten], complete: true, error: null });
    expect(await readList(d, args)).toMatchObject({ rows: [ten], complete: true });
    await refreshList({ ...d, pages: s.pages }, args);
    expect(s.asked.map(({ after, since }) => [after, since])).toEqual([
      [null, null], [null, null], ["rebuilt", { ...position, id: ten.id }],
    ]);
  });

  it.each([true, false])("resumes at the last source row within a shared block (partial read %s)", async partial => {
    const d = deps();
    const error = partial ? { kind: "network" as const, detail: "offline" } : null;
    const s = script<typeof kind>(done(fromIndexer, "cursor", { hasMore: partial, error }), done([], null));
    await refreshList({ ...d, pages: s.pages }, args);
    expect(await readList(d, args)).toMatchObject({ rows: canonical, complete: !partial, refreshedAt: partial ? null : clock });
    const next = await refreshList({ ...d, pages: s.pages }, args);
    expect(s.asked[1]).toMatchObject({ after: "cursor", since: position });
    expect(next).toMatchObject({ rows: canonical, complete: true });
  });

  it("preserves a successful empty read without a cursor", async () => {
    const d = deps();
    const s = script<typeof kind>(done([], null));
    await refreshList({ ...d, pages: s.pages }, args);
    expect(await readList(d, args)).toMatchObject({ rows: [], complete: true, refreshedAt: clock });
  });
});
