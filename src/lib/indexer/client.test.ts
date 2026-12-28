import { describe, expect, it, vi } from "vitest";

import { MAX_PAGES_DEFAULT, PAGE_SIZE_DEFAULT, PAGE_SIZE_MAX, createIndexerClient, type FetchLike } from "./client";
import tradesPage1 from "./fixtures/myTrades.page1.json";
import tradesPage2 from "./fixtures/myTrades.page2.json";
import myDeposits from "./fixtures/myDeposits.json";
import myWithdrawals from "./fixtures/myWithdrawals.json";
import myOrders from "./fixtures/myOrders.json";
import { readHealth } from "./rows";
import healthFixture from "./fixtures/health.json";

const URL = "https://indexer.example/graphql";
const ALICE = "0xd43593c715fdd31c61141abd04a99fd6822c8558854ccde39a5684e7a56da27d";
const CAROL = "0x90b5ab205c6974c9ea841be688864633dc9ca8a357843eeacf2314649965fe22";

const reply = (body: unknown, status = 200): ReturnType<FetchLike> =>
  Promise.resolve({ ok: status >= 200 && status < 300, status, text: async () => (typeof body === "string" ? body : JSON.stringify(body)) });

const one = (body: unknown, status = 200): FetchLike => () => reply(body, status);

const tradeConn = (nodes: unknown[], hasNextPage: boolean, endCursor: string | null) => ({
  data: { venueTrades: { nodes, pageInfo: { hasNextPage, endCursor } } },
});
const [T1, T2] = tradesPage1.data.venueTrades.nodes;
const T3 = tradesPage2.data.venueTrades.nodes[0];

describe("what is sent and how much is read", () => {
  it("sends no credentials and refuses redirects", async () => {
    const inits: Parameters<FetchLike>[1][] = [];
    await createIndexerClient({ url: URL, fetch: (_u, init) => (inits.push(init), reply(tradesPage1)) }).page("trades", ALICE, null);
    expect(inits[0]).toMatchObject({ method: "POST", credentials: "omit", redirect: "error" });
  });

  it("refuses a reply larger than the cap, by its declared length, its stream or its text", async () => {
    const big = "x".repeat(2_000);
    const declared: FetchLike = () =>
      Promise.resolve({ ok: true, status: 200, text: async () => big, headers: { get: (n: string) => (n === "content-length" ? "999999999" : null) } });
    const streamed: FetchLike = () =>
      Promise.resolve({
        ok: true,
        status: 200,
        text: async () => { throw new Error("the stream is read, not text()"); },
        body: new ReadableStream<Uint8Array>({
          start(c) {
            for (let i = 0; i < 4; i++) c.enqueue(new TextEncoder().encode(big));
            c.close();
          },
        }),
      });
    for (const fetch of [declared, streamed, one(big)]) {
      const got = await createIndexerClient({ url: URL, fetch, maxReplyBytes: 1_000 }).health();
      expect(got).toEqual({ ok: false, error: { kind: "malformed", detail: "the reply is larger than 1000 bytes" } });
    }
    // The twin: a reply within the cap is read, from a stream too.
    const small: FetchLike = () =>
      Promise.resolve({
        ok: true,
        status: 200,
        text: async () => "",
        body: new ReadableStream<Uint8Array>({
          start(c) {
            c.enqueue(new TextEncoder().encode(JSON.stringify(tradesPage1)));
            c.close();
          },
        }),
      });
    const got = await createIndexerClient({ url: URL, fetch: small }).page("trades", ALICE, null);
    expect(got.ok).toBe(true);
  });
});

describe("an indexed outcome for a waiting trade", () => {
  const target = { genesis: healthFixture.data._metadata.genesisHash, account: ALICE, market: "native_local:1", id: "57" };
  const row = myOrders.data.venueOrders.nodes[0];
  it("checks the index identity before looking up the latest revision of one wallet order and pair", async () => {
    const calls: { query: string; variables: Record<string, unknown> }[] = [];
    const fetch: FetchLike = (_url, init) => {
      const sent = JSON.parse(init.body); calls.push(sent);
      return reply(calls.length === 1 ? healthFixture : { data: { ...healthFixture.data,
        venueOrders: { nodes: [row], pageInfo: { hasNextPage: false, endCursor: "one" } } } });
    };
    const result = await createIndexerClient({ url: URL, fetch }).orderRecord(target);
    expect(calls).toHaveLength(2);
    expect(calls[0].variables).toEqual({});
    expect(calls[1].variables).toMatchObject({ account: ALICE, market: target.market, id: target.id });
    expect(calls[1].query).toContain("SNAPSHOT_ID_DESC");
    expect(result).toMatchObject({ ok: true, value: { order: { id: "57", snapshotId: "11", outcome: "cancelled" },
      source: { genesisHash: target.genesis } } });
  });

  it.each([{ id: "01" }, { id: "18446744073709551616" }, { market: "other" }, { account: "broken" }, { genesis: "bad" }])(
    "refuses an invalid past order reference before contacting the index (%j)", async change => {
      const fetch = vi.fn(one(healthFixture));
      expect((await createIndexerClient({ url: URL, fetch }).orderRecord({ ...target, ...change })).ok).toBe(false);
      expect(fetch).not.toHaveBeenCalled();
    });

  it("requires the same identified chain and deployment before and after sending the order reference", async () => {
    const meta = healthFixture.data._metadata;
    for (const [before, after, calls] of [
      [{ ...meta, genesisHash: CAROL }, meta, 1], [{ ...meta, deployments: {} }, meta, 1],
      [meta, { ...meta, genesisHash: CAROL }, 2], [meta, { ...meta, deployments: { "1": "different" } }, 2],
      [meta, { ...meta, lastProcessedHeight: 4000 }, 2],
    ] as const) {
      const fetch = vi.fn<FetchLike>((_url, init) => reply(JSON.parse(init.body).query.includes("venueOrders")
        ? { data: { _metadata: after, venueOrders: { nodes: [row], pageInfo: { hasNextPage: false, endCursor: "end" } } } }
        : { data: { _metadata: before } }));
      expect((await createIndexerClient({ url: URL, fetch }).orderRecord(target)).ok).toBe(false);
      expect(fetch).toHaveBeenCalledTimes(calls);
    }
  });

  it("keeps a withdrawn latest revision and refuses inconsistent or ambiguous order revisions", async () => {
    const lookup = (nodes: object[], more = false) => createIndexerClient({ url: URL, fetch: (_url, init) =>
      reply(JSON.parse(init.body).query.includes("venueOrders") ? { data: { ...healthFixture.data,
        venueOrders: { nodes, pageInfo: { hasNextPage: more, endCursor: nodes.length ? "end" : null } } } } : healthFixture),
    }).orderRecord(target);
    const older = { ...row, snapshotId: "9", outcome: "resting", reason: null, tsMs: "1794994811000" };
    expect(await lookup([{ ...row, revoked: true }, older], true)).toMatchObject({ ok: true, value: { order: { snapshotId: "11", revoked: true } } });
    expect(await lookup([])).toMatchObject({ ok: true, value: { order: null } });
    for (const rows of [[row, row], [older, row], [row, { ...older, side: "sell" }], [row, { ...older, price: "1" }],
      [row, { ...older, lots: "2" }], [row, { ...older, tsMs: "1794994813000" }], [row, { ...older, filledLots: "1" }]]) {
      expect((await lookup(rows)).ok).toBe(false);
    }
  });

  it("refuses a waiting trade index row for the wrong market or order", async () => {
    for (const change of [{ market: "native_local:2" }, { id: "58" }, { account: CAROL }]) {
      const fetch: FetchLike = (_url, init) => reply(JSON.parse(init.body).query.includes("venueOrders") ? { data: {
        ...healthFixture.data, venueOrders: { nodes: [{ ...row, ...change }], pageInfo: { hasNextPage: false, endCursor: "end" } },
      } } : healthFixture);
      expect((await createIndexerClient({ url: URL, fetch }).orderRecord(target)).ok).toBe(false);
    }
  });
});

describe("a good reply", () => {
  it("is read, as the fixture tests prove the fixture is", async () => {
    const client = createIndexerClient({ url: URL, fetch: one(tradesPage1) });
    const got = await client.page("trades", ALICE, null);
    expect(got.ok && got.value.rows.map((r) => r.id)).toEqual(["100:97:100", "101:99:101"]);
  });
});

describe("failures are classified, never thrown", () => {
  it("network", async () => {
    const client = createIndexerClient({ url: URL, fetch: () => Promise.reject(new TypeError("Failed to fetch")) });
    expect(await client.health()).toEqual({ ok: false, error: { kind: "network", detail: "Failed to fetch" } });
  });

  it("http status, with the server's GraphQL message kept as detail", async () => {
    const got = await createIndexerClient({ url: URL, fetch: one({ errors: [{ message: "Syntax Error" }] }, 400) }).health();
    expect(got).toEqual({ ok: false, error: { kind: "http", status: 400, detail: "HTTP 400: Syntax Error" } });
    const page = await createIndexerClient({ url: URL, fetch: one("<html>bad gateway</html>", 502) }).health();
    expect(page).toEqual({ ok: false, error: { kind: "http", status: 502, detail: "HTTP 502" } });
  });

  it("GraphQL errors, even beside partial data", async () => {
    const body = { ...tradesPage1, errors: [{ message: "column \"fill\" does not exist" }] };
    const got = await createIndexerClient({ url: URL, fetch: one(body) }).page("trades", ALICE, null);
    expect(got).toEqual({ ok: false, error: { kind: "graphql", detail: "column \"fill\" does not exist" } });
  });

  it.each([
    ["not JSON", "<!doctype html><title>app</title>"],
    ["no data", { data: null }],
    ["a list", [1, 2]],
    ["no connection", { data: {} }],
    ["no nodes", { data: { venueTrades: { pageInfo: { hasNextPage: false, endCursor: null } } } }],
    ["no pageInfo", { data: { venueTrades: { nodes: [] } } }],
    ["more but no cursor", tradeConn([T1], true, null)],
    ["rows but no cursor", tradeConn([T1], false, null)],
    ["more with no rows", tradeConn([], true, "abc")],
    ["a bad row", tradeConn([T1, { ...T2, price: 2510000 }], false, "abc")],
    ["another account's row", tradeConn([{ ...T3, taker: CAROL, maker: CAROL }], false, "abc")],
  ])("malformed: %s", async (_, body) => {
    const got = await createIndexerClient({ url: URL, fetch: one(body) }).page("trades", ALICE, null);
    expect(!got.ok && got.error.kind).toBe("malformed");
  });

  it("names the field that failed, not the value", async () => {
    const got = await createIndexerClient({ url: URL, fetch: one(tradeConn([T1, { ...T2, price: "-5" }], false, "abc")) }).page("trades", ALICE, null);
    expect(got).toEqual({ ok: false, error: { kind: "malformed", detail: "venueTrades.nodes[1].price is not a whole number in digits" } });
  });

  it("refuses more rows than it asked for", async () => {
    const client = createIndexerClient({ url: URL, fetch: one(tradeConn([T1, T2, T3], false, "abc")), pageSize: 2 });
    const got = await client.page("trades", ALICE, null);
    expect(!got.ok && got.error.detail).toContain("more than the 2 rows");
  });

  it("refuses an account it cannot read before asking", async () => {
    const fetch = vi.fn(one(tradesPage1));
    const got = await createIndexerClient({ url: URL, fetch }).page("trades", "nobody", null);
    expect(!got.ok && got.error.kind).toBe("malformed");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("an order list holding someone else's order is refused", async () => {
    const nodes = myOrders.data.venueOrders.nodes.map((o, i) => (i === 1 ? { ...o, account: CAROL } : o));
    const body = { data: { venueOrders: { nodes, pageInfo: myOrders.data.venueOrders.pageInfo } } };
    const got = await createIndexerClient({ url: URL, fetch: one(body) }).page("orders", ALICE, null);
    expect(!got.ok && got.error.detail).toBe("venueOrders.nodes[1] is another account's");
  });
});

describe("timeout and abort", () => {
  it("times out a transport that never answers, even one that ignores its signal", async () => {
    vi.useFakeTimers();
    try {
      const client = createIndexerClient({ url: URL, fetch: () => new Promise(() => undefined), timeoutMs: 1_000 });
      const pending = client.health();
      await vi.advanceTimersByTimeAsync(1_000);
      expect(await pending).toEqual({ ok: false, error: { kind: "timeout", detail: "no answer within 1000 ms" } });
    } finally {
      vi.useRealTimers();
    }
  });

  it("passes the abort to fetch and says it was stopped", async () => {
    const controller = new AbortController();
    let seen: AbortSignal | null = null;
    const fetch: FetchLike = (_, init) => {
      seen = init.signal;
      return new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
    };
    const pending = createIndexerClient({ url: URL, fetch }).health(controller.signal);
    controller.abort();
    expect(await pending).toEqual({ ok: false, error: { kind: "aborted", detail: "stopped" } });
    expect(seen!.aborted).toBe(true);
  });

  it("does not send when already stopped", async () => {
    const fetch = vi.fn(one({ data: {} }));
    const controller = new AbortController();
    controller.abort();
    const got = await createIndexerClient({ url: URL, fetch }).health(controller.signal);
    expect(!got.ok && got.error.kind).toBe("aborted");
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("paging", () => {
  // Serves `pages` in turn by the cursor asked for: page i answers after cursor `c<i-1>`.
  const paged = (pages: unknown[][], log: unknown[] = []): FetchLike => async (_, init) => {
    const { variables } = JSON.parse(init.body) as { variables: { after: string | null; first: number } };
    log.push(variables);
    const i = variables.after === null ? 0 : Number(variables.after.slice(1)) + 1;
    return reply(tradeConn(pages[i] ?? [], i < pages.length - 1, pages[i]?.length ? `c${i}` : null));
  };

  it("bounds the page size and the pages per refresh", async () => {
    expect(createIndexerClient({ url: URL }).pageSize).toBe(PAGE_SIZE_DEFAULT);
    expect(createIndexerClient({ url: URL, pageSize: 10_000 }).pageSize).toBe(PAGE_SIZE_MAX);
    expect(createIndexerClient({ url: URL, pageSize: 0 }).pageSize).toBe(1);
    expect(createIndexerClient({ url: URL }).maxPages).toBe(MAX_PAGES_DEFAULT);
    expect(createIndexerClient({ url: URL, maxPages: 1e9 }).maxPages).toBe(100);
  });

  it("stops at the page budget and says there is more, with the cursor to resume from", async () => {
    const log: unknown[] = [];
    const client = createIndexerClient({ url: URL, fetch: paged([[T1], [T2], [T3]], log), pageSize: 1, maxPages: 2 });
    const got = await client.pages("trades", ALICE, null, null);
    expect(got).toMatchObject({ hasMore: true, pages: 2, endCursor: "c1", error: null });
    expect(got.rows.map((r) => r.id)).toEqual(["100:97:100", "101:99:101"]);
    const rest = await client.pages("trades", ALICE, "c1", { kind: "trades", seq: "101", fill: 1 });
    expect(rest).toMatchObject({ hasMore: false, pages: 1, endCursor: "c2", error: null });
    expect(rest.rows.map((r) => r.id)).toEqual(["205:150:205"]);
    expect(log).toEqual([
      { account: ALICE, after: null, first: 1 },
      { account: ALICE, after: "c0", first: 1 },
      { account: ALICE, after: "c1", first: 1 },
    ]);
  });

  it("keeps the good pages before a failure, and the cursor of the last one", async () => {
    let n = 0;
    const fetch: FetchLike = () => (n++ === 0 ? reply(tradeConn([T1], true, "c0")) : Promise.reject(new Error("offline")));
    const got = await createIndexerClient({ url: URL, fetch }).pages("trades", ALICE, null, null);
    expect(got).toMatchObject({ hasMore: true, pages: 1, endCursor: "c0", error: { kind: "network" } });
    expect(got.rows.map((r) => r.id)).toEqual(["100:97:100"]);
  });

  it("refuses trades out of log order, or at or before the stored position", async () => {
    const backwards = await createIndexerClient({ url: URL, fetch: one(tradeConn([T2, T1], false, "c0")) }).pages("trades", ALICE, null, null);
    expect(backwards.error?.detail).toBe("venueTrades.nodes[1] is out of order");
    expect(backwards.rows).toEqual([]);
    expect(backwards.endCursor).toBeNull();
    const repeat = await createIndexerClient({ url: URL, fetch: one(tradeConn([T2], false, "c1")) }).pages("trades", ALICE, "c0", { kind: "trades", seq: "101", fill: 1 });
    expect(repeat.error?.kind).toBe("malformed");
    expect(repeat.endCursor).toBe("c0");
    // The twin: the next fill of the same entry follows.
    const next = await createIndexerClient({ url: URL, fetch: one(tradeConn([{ ...T2, fill: 2, id: "101:98:101", makerOrder: "98" }], false, "c1")) }).pages("trades", ALICE, "c0", { kind: "trades", seq: "101", fill: 1 });
    expect(next.error).toBeNull();
  });

  it("refuses a cursor that does not move", async () => {
    const got = await createIndexerClient({ url: URL, fetch: one(tradeConn([T1], true, "same")) }).pages("trades", ALICE, "same", null);
    expect(got.error?.detail).toBe("venueTrades.pageInfo.endCursor did not move");
  });

  it("an empty answer keeps the cursor it was asked from", async () => {
    const got = await createIndexerClient({ url: URL, fetch: one(tradeConn([], false, null)) }).pages("trades", ALICE, "c9", { kind: "trades", seq: "205", fill: 0 });
    expect(got).toEqual({ rows: [], endCursor: "c9", hasMore: false, pages: 1, error: null });
  });
});

describe.each(["deposits", "withdrawals"] as const)("resuming %s pages", kind => {
  const connection = kind === "deposits" ? "venueDeposits" : "venueWithdrawals";
  const node = (index: number) => kind === "deposits"
    ? { ...myDeposits.data.venueDeposits.nodes[0], id: `4790-${index}` }
    : { ...myWithdrawals.data.venueWithdrawals.nodes[0], id: `12-${index}`, index };
  const page = (nodes: ReturnType<typeof node>[], endCursor: string, hasNextPage: boolean) =>
    ({ data: { [connection]: { nodes, pageInfo: { hasNextPage, endCursor } } } });
  const read = (last: ReturnType<typeof page>) => {
    const replies = [page([node(1)], "first", true), page([node(2)], "second", true), last];
    const fetch: FetchLike = () => reply(replies.shift());
    return createIndexerClient({ url: URL, fetch, maxPages: 3 }).pages(kind, ALICE, "saved", null);
  };

  it.each([
    ["saved", false], ["first", true], ["first", false], ["second", false],
  ] as const)("keeps the last accepted page when a cursor repeats (%s, more=%s)", async (cursor, more) => {
    const got = await read(page([node(3)], cursor, more));
    expect(got).toMatchObject({ pages: 2, endCursor: "second", hasMore: true, error: { kind: "malformed" } });
    expect(got.rows.map(row => row.id)).toEqual([node(1).id, node(2).id]);
  });

  it("keeps the last record's cursor when an empty final page supplies another one", async () => {
    const got = await read(page([], "empty", false));
    expect(got).toMatchObject({ pages: 3, endCursor: "second", hasMore: false, error: null });
    expect(got.rows.map(row => row.id)).toEqual([node(1).id, node(2).id]);
  });

  it("accepts distinct records in the same block through the final cursor", async () => {
    const got = await read(page([node(3)], "third", false));
    expect(got).toMatchObject({ pages: 3, endCursor: "third", hasMore: false, error: null });
    expect(got.rows.map(row => row.id)).toEqual([node(1).id, node(2).id, node(3).id]);
  });
});

describe("the market query", () => {
  it("refuses a start that is not a time, without asking", async () => {
    const fetch = vi.fn(one(tradesPage1));
    const got = await createIndexerClient({ url: URL, fetch }).marketTrades("native_local:1", Number.NaN, null);
    expect(!got.ok && got.error.kind).toBe("malformed");
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("revoked snapshots", () => {
  it("reads every revoked snapshot id across pages", async () => {
    const pagesOf = [
      { data: { venueSnapshots: { nodes: [{ id: "7" }, { id: "9" }], pageInfo: { hasNextPage: true, endCursor: "s1" } } } },
      { data: { venueSnapshots: { nodes: [{ id: "12" }], pageInfo: { hasNextPage: false, endCursor: "s2" } } } },
    ];
    const asked: unknown[] = [];
    const client = createIndexerClient({
      url: URL,
      fetch: (_u, init) => {
        asked.push(JSON.parse(init.body).variables);
        return reply(pagesOf.shift());
      },
    });
    const got = await client.revokedSnapshots();
    expect(got).toEqual({ ok: true, value: new Set(["7", "9", "12"]) });
    expect(asked).toEqual([{ after: null, first: PAGE_SIZE_DEFAULT }, { after: "s1", first: PAGE_SIZE_DEFAULT }]);
  });

  const metadata = healthFixture.data._metadata;
  const source = readHealth(metadata, "_metadata");
  const snap = (ids: string[], cursor: string | null, more: boolean, meta: unknown = metadata) => ({
    data: { _metadata: meta, venueSnapshots: { nodes: ids.map(id => ({ id })), pageInfo: { endCursor: cursor, hasNextPage: more } } },
  });
  it.each([
    ["an unidentified source", [snap(["7"], "s1", false, null)]],
    ["an older index height", [snap(["7"], "s1", false, { ...metadata, lastProcessedHeight: 4839 })]],
    ["a moving index height during pagination", [snap(["7"], "s1", true), snap(["8"], "s2", false, { ...metadata, lastProcessedHeight: 4841 })]],
    ["an index with a new deployment", [snap(["7"], "s1", true), snap(["8"], "s2", false, { ...metadata, deployments: { "1": "new" } })]],
    ["an index on a different network", [snap(["7"], "s1", false, { ...metadata, genesisHash: "0x" + "ab".repeat(32) })]],
    ["a reused cursor on the last page", [snap(["7"], "s1", true), snap(["8"], "s2", true), snap(["9"], "s1", false)]],
    ["a duplicate snapshot ID across pages", [snap(["3", "7"], "s1", true), snap(["3"], "s2", false)]],
    ["a duplicate snapshot ID", [snap(["7", "7"], "s1", false)]],
  ] as const)("refuses the whole withdrawn list for %s", async (_why, responses) => {
    const queue = [...responses];
    const client = createIndexerClient({ url: URL, fetch: () => reply(queue.shift()) });
    expect((await client.revokedSnapshots(undefined, source)).ok).toBe(false);
  });

  it("follows opaque cursors when the index sorts snapshot identifiers as text", async () => {
    const queue = [snap(["1", "12"], "s1", true), snap(["2", "9"], "s2", false)];
    const result = await createIndexerClient({ url: URL, fetch: () => reply(queue.shift()) }).revokedSnapshots(undefined, source);
    expect(result).toEqual({ ok: true, value: new Set(["1", "12", "2", "9"]) });
  });

  it("asks for the withdrawn list identity and accepts a stable index newer than the range", async () => {
    const newer = { ...metadata, lastProcessedHeight: 4841 };
    const queue = [snap(["9007199254740992"], "s1", true, newer), snap(["9007199254740993"], "s2", false, newer)];
    const fetch = vi.fn<FetchLike>(() => reply(queue.shift()));
    const result = await createIndexerClient({ url: URL, fetch }).revokedSnapshots(undefined, source);
    expect(result).toEqual({ ok: true, value: new Set(["9007199254740992", "9007199254740993"]) });
    for (const [, init] of fetch.mock.calls) {
      const { query } = JSON.parse(init.body);
      expect(query.match(/_metadata\s*\{([^}]+)/)?.[1]?.trim().split(/\s+/).sort())
        .toEqual(["deployments", "genesisHash", "lastProcessedHeight", "targetHeight"]);
    }
  });

  it("refuses an id that is not a snapshot number, and says why a read failed", async () => {
    const bad = { data: { venueSnapshots: { nodes: [{ id: "x" }], pageInfo: { hasNextPage: false, endCursor: "s" } } } };
    expect((await createIndexerClient({ url: URL, fetch: one(bad) }).revokedSnapshots()).ok).toBe(false);
    const down = await createIndexerClient({ url: URL, fetch: () => Promise.reject(new TypeError("Failed to fetch")) }).revokedSnapshots();
    expect(down).toEqual({ ok: false, error: { kind: "network", detail: "Failed to fetch" } });
  });
});

describe("looking up one collected withdrawal", () => {
  const row = myWithdrawals.data.venueWithdrawals.nodes[0];
  const meta = healthFixture.data._metadata;
  const target = { genesis: meta.genesisHash, account: ALICE, snapshotId: 12, index: 0, asset: row.asset, amount: row.amount };
  const connection = (nodes: unknown[], hasNextPage = false) => ({
    nodes, pageInfo: { hasNextPage, endCursor: nodes.length ? "c1" : null },
  });
  const reader = (metadata: unknown, result: unknown) => {
    const fetch = vi.fn<FetchLike>().mockImplementationOnce(one({ data: { _metadata: metadata } })).mockImplementationOnce(one(result));
    return { fetch, client: createIndexerClient({ url: URL, fetch }) };
  };
  it("checks the network before sending the account and requests just the matching leaf", async () => {
    const { fetch, client } = reader(meta, { data: { _metadata: meta, venueWithdrawals: connection([row]) } });
    const result = await client.collectionRecord(target);
    expect(result).toMatchObject({ ok: true, value: { id: row.id, blockNumber: row.blockNumber, extrinsicHash: row.extrinsicHash, timeMs: Date.parse("2026-11-18T10:01:24Z") } });
    const [health, record] = fetch.mock.calls.map(([, init]) => JSON.parse(init.body));
    expect(health.variables).toEqual({});
    expect(record.variables).toEqual({ account: ALICE, snapshotId: "12", index: 0 });
    for (const term of ["_metadata", "first: 1", "account: { equalTo: $account }", "snapshotId: { equalTo: $snapshotId }", "index: { equalTo: $index }"]) expect(record.query).toContain(term);
    expect(record.query).toMatch(/\$snapshotId: BigFloat!/);
  });
  it.each([null, "0x" + "ab".repeat(32)])("withholds the account lookup if the source reports %s", async genesisHash => {
    const { fetch, client } = reader({ ...meta, genesisHash }, null);
    expect((await client.collectionRecord(target)).ok).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it.each([
    ["a changed network", { _metadata: { ...meta, genesisHash: "0x" + "ab".repeat(32) } }],
    ["another owner", { venueWithdrawals: connection([{ ...row, account: CAROL }]) }],
    ["another snapshot", { venueWithdrawals: connection([{ ...row, id: "13-0", snapshotId: "13" }]) }],
    ["another index", { venueWithdrawals: connection([{ ...row, id: "12-1", index: 1 }]) }],
    ["another asset", { venueWithdrawals: connection([{ ...row, asset: "native" }]) }],
    ["another amount", { venueWithdrawals: connection([{ ...row, amount: "120000001" }]) }],
    ["ambiguous results", { venueWithdrawals: connection([row], true) }],
    ["a malformed date", { venueWithdrawals: connection([{ ...row, timestamp: "yesterday" }]) }],
  ])("refuses evidence from %s", async (_name, damage) => {
    const { client } = reader(meta, { data: { _metadata: meta, venueWithdrawals: connection([row]), ...damage as object } });
    expect((await client.collectionRecord(target)).ok).toBe(false);
  });
  it("distinguishes a one-unit mismatch beyond the safe integer limit", async () => {
    const { client } = reader(meta, { data: { _metadata: meta, venueWithdrawals: connection([{ ...row, amount: "9007199254740993" }]) } });
    expect((await client.collectionRecord({ ...target, amount: "9007199254740992" })).ok).toBe(false);
  });
  it("accepts collection to another recipient and an unavailable transaction hash", async () => {
    const { client } = reader(meta, { data: { _metadata: meta, venueWithdrawals: connection([{ ...row, recipient: CAROL, extrinsicHash: null }]) } });
    expect(await client.collectionRecord(target)).toMatchObject({ ok: true, value: { recipient: CAROL, extrinsicHash: null } });
  });
  it.each([{ account: "unknown" }, { snapshotId: -1 }, { index: 2 ** 31 }])("rejects invalid lookup inputs before reading the source (%o)", async damage => {
    const { fetch, client } = reader(meta, null);
    expect((await client.collectionRecord({ ...target, ...damage })).ok).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("keeps an empty matching reply distinct from a failed read", async () => {
    const { client } = reader(meta, { data: { _metadata: meta, venueWithdrawals: connection([]) } });
    expect(await client.collectionRecord(target)).toEqual({ ok: true, value: null });
  });
});

describe("reading the funding wallet's collected sends", () => {
  const meta = healthFixture.data._metadata;
  const row = myWithdrawals.data.venueWithdrawals.nodes[0];
  const answer = (genesisHash: string | null, nodes = [row]) => ({ data: {
    _metadata: { ...meta, genesisHash }, venueWithdrawals: { nodes, pageInfo: { hasNextPage: false, endCursor: "c" } },
  } });
  const make = (healthGenesis: string | null, response: unknown) => {
    const fetch = vi.fn<FetchLike>().mockImplementationOnce(one({ data: { _metadata: { ...meta, genesisHash: healthGenesis } } })).mockImplementationOnce(one(response));
    return { fetch, client: createIndexerClient({ url: URL, fetch }) };
  };
  it("asks for network metadata on the page with the canonical account filter", async () => {
    const { fetch, client } = make(meta.genesisHash, answer(meta.genesisHash));
    const got = await client.collectionPages(ALICE, meta.genesisHash, null, null);
    expect(got).toMatchObject({ rows: [{ id: row.id }], error: null, hasMore: false });
    const query = JSON.parse(fetch.mock.calls[1][1].body);
    expect(query.query).toMatch(/_metadata\s*\{[^}]*genesisHash/);
    expect(query.variables).toEqual({ account: ALICE, after: null, first: PAGE_SIZE_DEFAULT });
  });
  it("retains the validated collection page metadata independently of the health preflight", async () => {
    const reply = answer(meta.genesisHash);
    const { client } = make(meta.genesisHash, { data: { ...reply.data,
      _metadata: { ...meta, lastProcessedHeight: "9007199254740993", targetHeight: "9007199254741004" } } });
    const page = await client.collectionPages(ALICE, meta.genesisHash, null, null);
    expect(page.error).toBeNull();
    expect(page.source).toMatchObject({ genesisHash: meta.genesisHash, lastProcessedHeight: "9007199254740993", targetHeight: "9007199254741004" });
  });

  it("pins collection pages to the reported deployment, including the page response", async () => {
    const { client, fetch } = make(meta.genesisHash, { data: { ...answer(meta.genesisHash).data,
      _metadata: { ...meta, deployments: { "1": "a-rebuilt-source" } } } });
    const got = await client.collectionPages(ALICE, meta.genesisHash, null, null);
    expect(got.error?.kind).toBe("deploymentChanged");
    expect(got.rows).toHaveLength(0);
    expect(JSON.parse(fetch.mock.calls[1][1].body).query).toMatch(/_metadata\s*\{[^}]*deployments/);
  });
  it("can continue a source that consistently omits the optional deployment", async () => {
    const { deployments, ...metadata } = meta;
    const fetch = vi.fn<FetchLike>()
      .mockImplementationOnce(one({ data: { _metadata: metadata } }))
      .mockImplementationOnce(one({ data: { ...answer(meta.genesisHash).data, _metadata: metadata } }));
    const client = createIndexerClient({ url: URL, fetch });
    const page = await client.collectionPages(ALICE, meta.genesisHash, "prior", null, undefined, null);
    expect(page).toMatchObject({ error: null, deployment: null, rows: [{ id: row.id }] });
  });
  it.each([null, CAROL])("withholds the account when the source network is %s", async other => {
    const { fetch, client } = make(other, answer(meta.genesisHash));
    const got = await client.collectionPages(ALICE, meta.genesisHash, null, null);
    expect(got.error).toBeTruthy();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it.each([answer(CAROL), answer(null), answer(meta.genesisHash, [{ ...row, account: CAROL }])])("drops a page whose network or owner differs", async response => {
    const { client } = make(meta.genesisHash, response);
    const got = await client.collectionPages(ALICE, meta.genesisHash, null, null);
    expect(got.rows).toEqual([]);
    expect(got.error).toBeTruthy();
  });
});

describe("deposit history for a funding wallet", () => {
  const meta = healthFixture.data._metadata;
  const genesis = meta.genesisHash;
  const result = (m: unknown, wallet = ALICE) => ({ data: { _metadata: m, venueDeposits: {
    nodes: [{ ...myDeposits.data.venueDeposits.nodes[0], account: wallet }], pageInfo: { endCursor: "c", hasNextPage: false } } } });
  it("checks the origin before sending an account and verifies identity in the deposit page", async () => {
    const fetch = vi.fn<FetchLike>().mockImplementationOnce(one(healthFixture)).mockImplementationOnce(one(result(meta)));
    const got = await createIndexerClient({ url: URL, fetch }).transferPages("deposits", ALICE, genesis, null, null);
    expect(got).toMatchObject({ error: null, rows: [{ id: "4790-3" }] });
    const query = JSON.parse(fetch.mock.calls[1][1].body);
    expect(query.query).toMatch(/_metadata\s*\{[^}]*genesisHash[^}]*deployments/);
    expect(query.variables.account).toBe(ALICE);
  });
  it.each(["trades", "orders"] as const)("does not turn the %s round", async kind => {
    const fetch = vi.fn<FetchLike>();
    const got = await createIndexerClient({ url: URL, fetch }).accountPages(kind, ALICE, genesis, null, null, { newestFirst: true, range: { fromMs: 1, throughMs: 2 } });
    expect(got.error?.kind).toBe("malformed"); expect(fetch).not.toHaveBeenCalled();
  });
  it.each(["deposits", "withdrawals"] as const)("reads the newest %s first and refuses a page in another order", async kind => {
    const nodes = kind === "deposits" ? myDeposits.data.venueDeposits.nodes : [...Array(2)].map((_, i) => ({ ...myWithdrawals.data.venueWithdrawals.nodes[0], blockNumber: String(4800 + i), id: `1${i}-0`, snapshotId: `1${i}` }));
    const name = kind === "deposits" ? "venueDeposits" : "venueWithdrawals";
    const read = (rows: unknown[], after: string | null = null, since: Parameters<ReturnType<typeof createIndexerClient>["transferPages"]>[4] = null) => {
      const fetch = vi.fn<FetchLike>().mockImplementationOnce(one(healthFixture)).mockImplementationOnce(one({ data: { _metadata: meta,
        [name]: { nodes: rows, pageInfo: { endCursor: "c", hasNextPage: false } } } }));
      return { fetch, got: createIndexerClient({ url: URL, fetch }).accountPages(kind, ALICE, genesis, after, since, { newestFirst: true }) };
    };
    const down = read([...nodes].reverse());
    expect((await down.got).rows.map(row => row.id)).toEqual([nodes[1].id, nodes[0].id]);
    expect(JSON.parse(down.fetch.mock.calls[1][1].body).query).toContain("orderBy: [BLOCK_NUMBER_DESC, ID_DESC]");
    expect((await read(nodes).got).error?.kind).toBe("malformed");
    const forward = vi.fn<FetchLike>().mockImplementationOnce(one(healthFixture)).mockImplementationOnce(one({ data: { _metadata: meta, [name]: { nodes, pageInfo: { endCursor: "c", hasNextPage: false } } } }));
    expect((await createIndexerClient({ url: URL, fetch: forward }).transferPages(kind, ALICE, genesis, null, null)).error).toBeNull();
    // The next page goes on from the last row of the page before it.
    const since = { kind, blockNumber: nodes[0].blockNumber, id: nodes[0].id };
    expect((await read([nodes[1]], "a", since).got).error?.kind).toBe("malformed");
    expect((await read([nodes[0]], "a", { ...since, blockNumber: nodes[1].blockNumber }).got).error).toBeNull();
  });
  it.each(["preflight","page","owner","deployment"])("rejects a different %s", async damage => {
    const fetch = vi.fn<FetchLike>().mockImplementationOnce(one({ data: { _metadata: damage === "preflight" ? { ...meta, genesisHash: CAROL } : meta } }))
      .mockImplementationOnce(one(result(damage === "page" ? { ...meta, genesisHash: CAROL } :
        damage === "deployment" ? { ...meta, deployments: { "1": "other" } } : meta, damage === "owner" ? CAROL : ALICE)));
    const got = await createIndexerClient({ url: URL, fetch }).transferPages("deposits", ALICE, genesis, null, null);
    expect(got.rows).toEqual([]); expect(got.error).toBeTruthy();
    expect(fetch).toHaveBeenCalledTimes(damage === "preflight" ? 1 : 2);
  });
});

describe("indexed trade range export", () => {
  const range = { fromMs: Number(T1.tsMs), throughMs: Number(T2.tsMs) };
  const genesis = healthFixture.data._metadata.genesisHash;
  it.each([
    { fromMs: NaN, throughMs: range.throughMs },
    { fromMs: range.throughMs, throughMs: range.fromMs },
    { fromMs: 0, throughMs: 8640000000000001 },
  ])("refuses unusable dates before requesting history", async invalid => {
    const fetch = vi.fn(one(healthFixture));
    const client = createIndexerClient({ url: URL, fetch });
    const result = await client.accountPages("trades", ALICE, genesis, null, null, { range: invalid });
    expect(result.error?.kind).toBe("malformed");
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([null, {}])("requires an identified deployment before disclosing the account for a range (%j)", async deployments => {
    const fetch = vi.fn(one({ data: { _metadata: { ...healthFixture.data._metadata, deployments } } }));
    const result = await createIndexerClient({ url: URL, fetch }).accountPages("trades", ALICE, genesis, null, null, { range });
    expect(result.error).toBeTruthy();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetch.mock.calls[0][1].body).variables).toEqual({});
  });

  it("requests both date bounds, account roles and source identity, refusing a row outside the dates", async () => {
    const calls: { query: string; variables: Record<string, unknown> }[] = [];
    const client = createIndexerClient({ url: URL, fetch: (_url, init) => {
      const call = JSON.parse(init.body);
      calls.push(call);
      return reply(call.query.includes("venueTrades")
        ? { data: { ...healthFixture.data, ...tradeConn([T3], false, "tail").data } } : healthFixture);
    } });
    const result = await client.accountPages("trades", ALICE, genesis, null, null, { range });
    expect(result).toMatchObject({ rows: [], error: { kind: "malformed" } });
    expect(calls[1].query).toMatch(/tsMs:\s*\{\s*greaterThanOrEqualTo:\s*\$fromMs,?\s+lessThanOrEqualTo:\s*\$throughMs/);
    expect(calls[1].query).toContain("or: [{ maker: { equalTo: $account } }, { taker: { equalTo: $account } }]");
    expect(calls[1].query).toContain("_metadata { genesisHash lastProcessedHeight targetHeight deployments }");
    expect(calls[1].variables).toMatchObject({ account: ALICE, fromMs: T1.tsMs, throughMs: T2.tsMs });
  });
});

describe("indexed order range reads", () => {
  const order = myOrders.data.venueOrders.nodes[0];
  const meta = healthFixture.data._metadata;
  const at = Number(order.tsMs);
  const range = { fromMs: at - 1, throughMs: at + 1 };
  function clientFor(row = order, metadata = meta, health: unknown = healthFixture) {
    const fetch = vi.fn<FetchLike>().mockImplementationOnce(one(health))
      .mockImplementationOnce(one({ data: { _metadata: metadata, venueOrders: {
        nodes: [row], pageInfo: { hasNextPage: false, endCursor: "one" },
      } } }));
    return { client: createIndexerClient({ url: URL, fetch }), fetch };
  }
  it("requests the connected account, inclusive outcome dates, snapshot ordering and page identity", async () => {
    const { client, fetch } = clientFor();
    const result = await client.accountPages("orders", ALICE, meta.genesisHash, null, null, { range });
    expect(result.error).toBeNull();
    expect(result.rows.map(r => r.id)).toEqual([order.id]);
    expect(JSON.parse(fetch.mock.calls[0][1].body).variables).toEqual({});
    const { query, variables } = JSON.parse(fetch.mock.calls[1][1].body);
    expect(query).toMatch(/venueOrders\s*\(/);
    expect(query).toContain("orderBy: [SNAPSHOT_ID_ASC, ID_ASC]");
    expect(query).toMatch(/account:\s*\{\s*equalTo: \$account/);
    expect(query).toMatch(/tsMs:\s*\{\s*greaterThanOrEqualTo: \$fromMs,\s*lessThanOrEqualTo: \$throughMs/);
    expect(query).toMatch(/_metadata\s*\{[^}]*genesisHash[^}]*deployments/);
    expect(variables).toMatchObject({ account: ALICE, fromMs: String(at-1), throughMs: String(at+1), after: null });
  });
  it.each([
    ["early", { tsMs: String(at - 2) }], ["late", { tsMs: String(at + 2) }], ["another wallet", { account: CAROL }],
  ])("rejects %s order returned by an index that ignored the filter", async (_label, changed) => {
    const { client } = clientFor({ ...order, ...(changed as object) });
    const result = await client.accountPages("orders", ALICE, meta.genesisHash, null, null, { range });
    expect(result.pages).toBe(0);
    expect(result.rows).toEqual([]);
    expect(result.error?.detail).toContain("venueOrders");
  });
  it("keeps the final data page's heights distinct from the initial health check", async () => {
    const { client } = clientFor(order, { ...meta, lastProcessedHeight: 57, targetHeight: 61 });
    const result = await client.accountPages("orders", ALICE, meta.genesisHash, null, null, { range });
    expect(result).toMatchObject({ error: null, source: { lastProcessedHeight: "57", targetHeight: "61" } });
  });
  it("declines a date filter on a transfer page before sending a wallet query", async () => {
    const { client, fetch } = clientFor();
    const result = await client.page("deposits", ALICE, null, undefined, undefined, undefined, range);
    expect(result.ok).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("requires matching genesis and deployment on the order page itself", async () => {
    for (const metadata of [{ ...meta, genesisHash: CAROL }, { ...meta, deployments: { "1": "rebuilt" } }]) {
      const { client, fetch } = clientFor(order, metadata);
      const result = await client.accountPages("orders", ALICE, meta.genesisHash, null, null, { range });
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(result.rows).toEqual([]);
      expect(result.error).toBeTruthy();
    }
  });
  it("withholds the wallet until the order index identifies its deployment", async () => {
    const { client, fetch } = clientFor(order, meta, { data: { _metadata: { ...meta, deployments: {} } } });
    const result = await client.accountPages("orders", ALICE, meta.genesisHash, null, null, { range });
    expect(result.error).toBeTruthy();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetch.mock.calls[0][1].body).variables).toEqual({});
  });
  it.each([undefined, { throughMs: at, fromMs: at+1 }])("requires valid dates before requesting orders (%j)", async invalid => {
    const { client, fetch } = clientFor();
    const result = await client.accountPages("orders", ALICE, meta.genesisHash, null, null, { range: invalid });
    expect(result.error?.kind).toBe("malformed");
    expect(fetch).not.toHaveBeenCalled();
  });
});
