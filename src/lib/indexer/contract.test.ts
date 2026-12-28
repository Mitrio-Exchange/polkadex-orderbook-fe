// @vitest-environment node
// (jsdom's TextEncoder breaks the SS58 checksum, as src/venue's own tests note by running in node.)
// The client end to end against the contract (docs/INDEXER.md sections 2 and 3), with a stubbed
// fetch serving the fixtures in ./fixtures. The fixtures are HAND-WRITTEN from INDEXER.md, not
// recorded from a live indexer: there is no testnet indexer yet (question Q3). When one exists,
// replace them with recorded replies and keep these tests.
import { describe, expect, it } from "vitest";

import { createIndexerClient, type FetchLike } from "./client";
import { refreshList, resilientStorage } from "./cache";
import { DEPOSIT_FIELDS, HEALTH, MARKET_TRADES, MY_DEPOSITS, NEWEST_QUERY, MY_ORDERS, ORDER_RECORD, MY_TRADES, MY_WITHDRAWALS, ORDER_FIELDS, REVOKED_SNAPSHOTS, TRADE_FIELDS, WITHDRAWAL_FIELDS } from "./queries";
import health from "./fixtures/health.json";
import marketTrades from "./fixtures/marketTrades.json";
import myDeposits from "./fixtures/myDeposits.json";
import myOrders from "./fixtures/myOrders.json";
import tradesPage1 from "./fixtures/myTrades.page1.json";
import tradesPage2 from "./fixtures/myTrades.page2.json";
import myWithdrawals from "./fixtures/myWithdrawals.json";
import INDEXER_MD from "../../../docs/INDEXER.md?raw";

const ALICE_HEX = "0xd43593c715fdd31c61141abd04a99fd6822c8558854ccde39a5684e7a56da27d";
const ALICE_42 = "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY";
const ALICE_88 = "esqZdrqhgH8zy1wqYh1aLKoRyoRWLFbX9M62eKfaTAoK67pJ5";
const GENESIS = "0xf6e25502c425ac7995b8910fbc038813faa8d68277567cde98c61cc94ce02bf7";
const URL = "https://indexer.example/graphql";

// Field names of `type <name> @entity { ... }` in INDEXER.md's schema block.
const schemaFields = (entity: string): string[] => {
  const m = new RegExp(`type ${entity} @entity \\{([\\s\\S]*?)\\n\\}`).exec(INDEXER_MD);
  if (!m) throw new Error(`${entity} is not in INDEXER.md`);
  return m[1]
    .split("\n")
    .map((l) => /^\s*([A-Za-z_]+):/.exec(l)?.[1])
    .filter((f): f is string => f !== undefined);
};

type Call = { query: string; variables: Record<string, unknown> };

// Serves fixtures by operation, as a SubQuery query service would; records every request.
const stubIndexer = () => {
  const calls: Call[] = [];
  const fetch: FetchLike = async (url, init) => {
    expect(url).toBe(URL);
    expect(init.method).toBe("POST");
    expect(init.headers["Content-Type"]).toBe("application/json");
    const body = JSON.parse(init.body) as Call;
    calls.push(body);
    const op = /query (\w+)/.exec(body.query)?.[1];
    const reply =
      op === "MyTrades"
        ? body.variables.after === null
          ? tradesPage1
          : body.variables.after === tradesPage1.data.venueTrades.pageInfo.endCursor
            ? tradesPage2
            : { data: { venueTrades: { nodes: [], pageInfo: { hasNextPage: false, endCursor: null } } } }
        : op === "MyOrders"
          ? myOrders
          : op === "MyDeposits"
            ? myDeposits
            : op === "MyWithdrawals"
              ? myWithdrawals
              : op === "MarketTrades"
                ? marketTrades
                : op === "Health"
                  ? health
                  : { errors: [{ message: `unknown operation ${op}` }] };
    return { ok: true, status: 200, text: async () => JSON.stringify(reply) };
  };
  return { fetch, calls };
};

describe("the fixtures and the queries match INDEXER.md", () => {
  it.each([
    ["VenueTrade", TRADE_FIELDS, [tradesPage1.data.venueTrades.nodes, tradesPage2.data.venueTrades.nodes, marketTrades.data.venueTrades.nodes]],
    ["VenueOrder", ORDER_FIELDS, [myOrders.data.venueOrders.nodes]],
    ["VenueDeposit", DEPOSIT_FIELDS, [myDeposits.data.venueDeposits.nodes]],
    ["VenueWithdrawal", WITHDRAWAL_FIELDS, [myWithdrawals.data.venueWithdrawals.nodes]],
  ] as const)("%s: the selection is the entity's fields, and every fixture row has exactly them", (entity, selection, pages) => {
    const fields = schemaFields(entity);
    expect(fields.length).toBeGreaterThan(5);
    expect(selection.split(" ").sort()).toEqual([...fields].sort());
    const rows = (pages as readonly (readonly object[])[]).flat();
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(Object.keys(row).sort()).toEqual([...fields].sort());
  });

  it("sends the orderings and filters INDEXER.md section 3 states", () => {
    expect(MY_TRADES).toContain("orderBy: [SEQ_ASC, FILL_ASC]");
    expect(MY_TRADES).toContain("filter: { or: [{ maker: { equalTo: $account } }, { taker: { equalTo: $account } }] }");
    expect(MY_ORDERS).toContain("orderBy: [SNAPSHOT_ID_ASC, ID_ASC]");
    expect(ORDER_RECORD).toContain("orderBy: [SNAPSHOT_ID_DESC]");
    expect(ORDER_RECORD).toContain("first: 2");
    for (const key of ["account", "market", "id"]) expect(ORDER_RECORD).toContain(key + ": { equalTo: $" + key + " }");
    expect(ORDER_RECORD).toContain(ORDER_FIELDS);
    expect(MY_DEPOSITS).toContain("orderBy: [BLOCK_NUMBER_ASC, ID_ASC]");
    expect(MY_WITHDRAWALS).toContain("orderBy: [BLOCK_NUMBER_ASC, ID_ASC]");
    // The app shows transfers from the newest back; its cached lists go forward.
    for (const [kind, query] of Object.entries(NEWEST_QUERY)) {
      expect(query).toContain("orderBy: [BLOCK_NUMBER_DESC, ID_DESC]");
      expect(query).not.toContain("_ASC");
      expect(query).toContain(kind === "deposits" ? DEPOSIT_FIELDS : WITHDRAWAL_FIELDS);
    }
    expect(INDEXER_MD).toContain("`[BLOCK_NUMBER_DESC, ID_DESC]`");
    expect(MARKET_TRADES).toContain("tsMs: { greaterThanOrEqualTo: $fromMs }");
    expect(MARKET_TRADES).toContain("orderBy: [SEQ_ASC, FILL_ASC]");
    for (const q of [MY_TRADES, MY_ORDERS, MY_DEPOSITS, MY_WITHDRAWALS, MARKET_TRADES]) {
      expect(q).toContain("first: $first");
      expect(q).toContain("after: $after");
      expect(q).toContain("pageInfo { hasNextPage endCursor }");
    }
    expect(HEALTH).toContain("_metadata { lastProcessedHeight targetHeight genesisHash deployments }");
    // INDEXER.md names the same health fields.
    expect(INDEXER_MD).toContain("_metadata { lastProcessedHeight targetHeight genesisHash deployments }");
    // Revoked snapshots: the query and the document name the same filter and order.
    expect(REVOKED_SNAPSHOTS).toContain("filter: { revoked: { equalTo: true } }");
    expect(REVOKED_SNAPSHOTS).toContain("orderBy: [ID_ASC]");
    expect(INDEXER_MD).toContain("`revoked: { equalTo: true }`");
    // Orders page by snapshot in the query and in the document.
    expect(INDEXER_MD).toContain("orders by `snapshotId`");
    expect(INDEXER_MD).toMatch(/outcome: String!.*"rejected"/);
  });

  it("INDEXER.md says the fixtures are hand-written and the trade and order fields unconfirmed", () => {
    expect(INDEXER_MD).toMatch(/hand-written\s+from\s+this\s+contract/);
    expect(INDEXER_MD).toMatch(/not\s+recorded\s+from\s+a\s+live\s+indexer/);
    expect(INDEXER_MD).toMatch(/Not yet confirmed/);
  });
});

describe("the client against the recorded shape", () => {
  it("reads my trades across two pages, sending the hex key whichever address format it was given", async () => {
    for (const address of [ALICE_42, ALICE_88, ALICE_HEX]) {
      const { fetch, calls } = stubIndexer();
      const client = createIndexerClient({ url: URL, fetch });
      const got = await client.pages("trades", address, null, null);
      expect(got.error).toBeNull();
      expect(got.hasMore).toBe(false);
      expect(got.pages).toBe(2);
      expect(got.rows.map((t) => t.id)).toEqual(["100:97:100", "101:99:101", "205:150:205"]);
      expect(got.endCursor).toBe(tradesPage2.data.venueTrades.pageInfo.endCursor);
      expect(calls.map((c) => c.variables)).toEqual([
        { account: ALICE_HEX, after: null, first: 100 },
        { account: ALICE_HEX, after: tradesPage1.data.venueTrades.pageInfo.endCursor, first: 100 },
      ]);
    }
  });

  it("keeps amounts as integer strings, ids as digits and times as safe integers", async () => {
    const client = createIndexerClient({ url: URL, fetch: stubIndexer().fetch });
    const got = await client.pages("trades", ALICE_HEX, null, null);
    const first = got.rows[0];
    expect(first).toEqual({ ...tradesPage1.data.venueTrades.nodes[0], tsMs: Number(tradesPage1.data.venueTrades.nodes[0].tsMs) });
    expect(typeof first.price).toBe("string");
    expect(typeof first.seq).toBe("string");
    expect(typeof first.tsMs).toBe("number");
  });

  it("reads my past orders, deposits and withdrawals", async () => {
    const client = createIndexerClient({ url: URL, fetch: stubIndexer().fetch });
    const orders = await client.pages("orders", ALICE_42, null, null);
    expect(orders.error).toBeNull();
    expect(orders.rows.map((o) => [o.id, o.outcome, o.price])).toEqual([
      ["57", "cancelled", "2400000"],
      ["100", "filled", null],
      ["99", "resting", "2510000"],
    ]);
    const deposits = await client.pages("deposits", ALICE_42, null, null);
    expect(deposits.rows.map((d) => [d.id, d.extrinsicHash === null, d.timeMs])).toEqual([
      ["4790-3", false, Date.parse("2026-11-18T09:54:00.000Z")],
      ["4801-7", true, Date.parse("2026-11-18T09:56:12.000Z")],
    ]);
    const withdrawals = await client.pages("withdrawals", ALICE_42, null, null);
    expect(withdrawals.rows).toHaveLength(1);
    expect(withdrawals.rows[0]).toMatchObject({ id: "12-0", snapshotId: "12", index: 0, recipient: ALICE_HEX, amount: "120000000" });
  });

  it("reads a market's trades since a time, sending the time as digits", async () => {
    const { fetch, calls } = stubIndexer();
    const client = createIndexerClient({ url: URL, fetch });
    const from = Number(marketTrades.data.venueTrades.nodes[0].tsMs);
    const got = await client.marketTrades("native_local:1", from, null);
    expect(got.ok && got.value.rows.map((t) => t.id)).toEqual(["101:99:101", "205:150:205"]);
    expect(calls[0].variables).toEqual({ market: "native_local:1", fromMs: String(from), after: null, first: 100 });
    // A row before the start, or from another market, is refused rather than shown.
    const late = await client.marketTrades("native_local:1", from + 1, null);
    expect(!late.ok && late.error.kind).toBe("malformed");
    const other = await client.marketTrades("native_local:2", from, null);
    expect(!other.ok && other.error.kind).toBe("malformed");
  });

  it("reads health with the chain it serves", async () => {
    const client = createIndexerClient({ url: URL, fetch: stubIndexer().fetch });
    const got = await client.health();
    expect(got).toEqual({ ok: true, value: { lastProcessedHeight: "4840", targetHeight: "4842", genesisHash: GENESIS, deployment: '[["1","QmTestnetIndexerDeployment"]]' } });
  });

  it("fills the browser's list end to end and asks only for newer rows next time", async () => {
    const { fetch, calls } = stubIndexer();
    const client = createIndexerClient({ url: URL, fetch });
    const health = await client.health();
    if (!health.ok) throw new Error("health");
    const deps = { storage: resilientStorage(null), now: () => 1_000, pages: client.pages, chain: health.value };
    const first = await refreshList(deps, { genesis: GENESIS, account: ALICE_HEX, kind: "trades" });
    expect(first.rows.map((t) => t.id)).toEqual(["100:97:100", "101:99:101", "205:150:205"]);
    expect(first.complete).toBe(true);
    expect(first.storage).toEqual({ kind: "memory", reason: "unavailable" });
    calls.length = 0;
    const again = await refreshList(deps, { genesis: GENESIS, account: ALICE_HEX, kind: "trades" });
    expect(calls[0].variables.after).toBe(tradesPage2.data.venueTrades.pageInfo.endCursor);
    // Nothing newer: the list keeps its rows and its cursor, and is refreshed as of now.
    expect(again.error).toBeNull();
    expect(again.rows).toHaveLength(3);
    expect(again.complete).toBe(true);
    calls.length = 0;
    await refreshList(deps, { genesis: GENESIS, account: ALICE_HEX, kind: "trades" });
    expect(calls[0].variables.after).toBe(tradesPage2.data.venueTrades.pageInfo.endCursor);
  });
});
