// @vitest-environment node
// Node, not jsdom: under jsdom util-crypto computes SS58 checksums wrongly (two Uint8Array realms).
import { describe, expect, it, vi } from "vitest";

import { VenueError } from "./errors";
import { createVenueRest } from "./rest";

// UX learnings 8.5: fake only the network, with real Response objects.
const answer = (status: number, body: unknown) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const BASE = "http://127.0.0.1:8081";
const ALICE = "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY";
const TOKEN = `0x${"ab".repeat(32)}`;

const client = (...replies: Response[]) => {
  const fetch = vi.fn<typeof globalThis.fetch>();
  for (const reply of replies) fetch.mockResolvedValueOnce(reply);
  return { fetch, rest: createVenueRest({ baseUrl: `${BASE}/`, fetch }) };
};

const sent = (fetch: ReturnType<typeof vi.fn>, call = 0) => {
  const [url, init] = fetch.mock.calls[call] as [string, RequestInit];
  return { url, method: init.method, headers: (init.headers ?? {}) as Record<string, string>, body: init.body };
};

const BOOK = { seq: 26, market: "native_local:7", depth: 5, bids: [{ price: "900", lots: "5" }], asks: [] };
const WRITE = { seq: 13, logged: true, rejected: null, outcome: [{ resting: 13, remaining_lots: "10" }] };

describe("requests (api.md §3)", () => {
  it("puts /v1 in front, keeps a market id's colon in the path, and sends no token", async () => {
    const { fetch, rest } = client(answer(200, BOOK));
    await rest.book("native_local:7", 5);
    // The gateway splits the raw path and does not percent-decode it, so native_local%3A7 would be a 400.
    expect(sent(fetch)).toEqual({ url: `${BASE}/v1/markets/native_local:7/book?depth=5`, method: "GET", headers: {}, body: undefined });
  });

  it("gets current prices for Simple without reusing the browser cache", async () => {
    const { fetch, rest } = client(answer(200, { ...BOOK, depth: 20 }));
    await rest.book("native_local:7", 20);
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0][1]?.cache).toBe("no-store");
  });

  it("can cancel a fresh public depth read without credentials or a second request", async () => {
    const { fetch, rest } = client(answer(200, { ...BOOK, depth: 200 }));
    const stop = new AbortController();
    const read: (pair: string, depth: number, signal: AbortSignal) => Promise<unknown> = rest.book;
    await read("native_local:7", 200, stop.signal);
    expect(sent(fetch)).toEqual({ url: `${BASE}/v1/markets/native_local:7/book?depth=200`, method: "GET", headers: {}, body: undefined });
    expect(fetch.mock.calls[0][1]?.signal).toBe(stop.signal);
    expect(fetch.mock.calls[0][1]?.cache).toBe("no-store");
    stop.abort();
    await expect(read("native_local:7", 200, stop.signal)).rejects.toBe(stop.signal.reason);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("forwards cancellation to the public market read without credentials", async () => {
    const { fetch, rest } = client(answer(200, { seq: 1, markets: [] }));
    const stop = new AbortController();
    const read: (signal: AbortSignal) => Promise<unknown> = rest.markets;
    await read(stop.signal);
    expect(sent(fetch)).toEqual({ url: `${BASE}/v1/markets`, method: "GET", headers: {}, body: undefined });
    expect(fetch.mock.calls[0][1]?.signal).toBe(stop.signal);
    stop.abort();
    await expect(read(stop.signal)).rejects.toBe(stop.signal.reason);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("does not forward a signed body to a redirected endpoint", async () => {
    const {rest, fetch} = client(answer(202, WRITE));
    await rest.cancelOrder({ order_id: 42, body: {main: ALICE, proxy: ALICE, nonce: 2, signature: "0x"} });
    expect(fetch.mock.calls[0][1]?.redirect).toBe("error");
  });

  it("leaves out a parameter that was not given", async () => {
    const { fetch, rest } = client(answer(200, { seq: 26, market: "native_local:7", trades: [] }));
    await rest.trades("native_local:7");
    expect(sent(fetch).url).toBe(`${BASE}/v1/markets/native_local:7/trades`);
  });

  it("carries a session token in the authorization header and never in the URL (api.md §4)", async () => {
    const orders = { seq: 26, main: ALICE, nonce: 3, total_orders: 0, offset: 0, limit: 1, orders: [], history: [] };
    const { fetch, rest } = client(answer(200, orders), answer(200, { seq: 26, main: ALICE, balances: [] }));
    expect((await rest.orders(TOKEN, { limit: 1 })).nonce).toBe(3);
    await rest.balances(TOKEN, ALICE);
    const first = sent(fetch, 0);
    const second = sent(fetch, 1);
    expect(first.url).toBe(`${BASE}/v1/orders?limit=1`);
    expect(first.headers).toEqual({ authorization: `Bearer ${TOKEN}` });
    expect(second.url).toBe(`${BASE}/v1/balances?main=${ALICE}`);
    for (const { url } of [first, second]) expect(url).not.toContain(TOKEN);
  });

  it("sends a write's body as JSON, and a cancel's id in the path it was signed for", async () => {
    const { fetch, rest } = client(answer(202, WRITE), answer(202, WRITE));
    const order = { main: ALICE, proxy: ALICE, market: "native_local:7", side: "buy", nonce: 1, signature: "0x" } as never;
    await rest.placeOrder(order);
    await rest.cancelOrder({ order_id: 42, body: { main: ALICE, proxy: ALICE, nonce: 2, signature: "0x" } });
    expect(sent(fetch, 0)).toMatchObject({
      url: `${BASE}/v1/orders`,
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(order),
    });
    expect(sent(fetch, 1)).toMatchObject({ url: `${BASE}/v1/orders/42`, method: "DELETE" });
  });

  it("asks for a withdrawal proof by snapshot and index", async () => {
    const { fetch, rest } = client(answer(404, { error: "no such withdrawal in a proposed snapshot" }));
    await expect(rest.withdrawalProof(TOKEN, 2, 0)).rejects.toMatchObject({ kind: "not_found" });
    expect(sent(fetch).url).toBe(`${BASE}/v1/withdrawals/2/0/proof`);
  });
  it("passes a cancel's abort signal to fetch and refuses an already-ended send", async () => {
    const { fetch, rest } = client(answer(202, WRITE));
    const stop = new AbortController();
    const cancel = { order_id: 42, body: { main: ALICE, proxy: ALICE, nonce: 2, signature: "0x" } };
    await rest.cancelOrder(cancel, stop.signal);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][1]?.signal).toBe(stop.signal);
    stop.abort(new Error("ended"));
    await expect(rest.cancelOrder(cancel, stop.signal)).rejects.toThrow("ended");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("calls the page's own fetch with its receiver, which browsers require ('Illegal invocation')", async () => {
    let receiver: unknown = "not called";
    vi.stubGlobal("fetch", function (this: unknown) {
      receiver = this;
      return Promise.resolve(answer(200, { role: "sequencer", last_ingress_nonce: 1, chain_lag: 0, order_entry_open: true, fatal: false }));
    });
    try {
      await createVenueRest({ baseUrl: BASE }).health();
    } finally {
      vi.unstubAllGlobals();
    }
    expect(receiver).toBe(globalThis);
  });

  it("refuses before sending: no gateway configured, or a market id that is not one", () => {
    const fetch = vi.fn();
    expect(() => createVenueRest({ baseUrl: " ", fetch })).toThrow(/VENUE_GATEWAY_URL/);
    expect(() => createVenueRest({ baseUrl: BASE, fetch }).book("native/local:7")).toThrow(VenueError);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("answers (api.md §2, §13)", () => {
  it("a refusal keeps the gateway's sentence and its kind", async () => {
    const message =
      "order entry is closed: the last snapshot has not been accepted and the venue takes no new risk until it is. Reads and cancels still work.";
    const { rest } = client(answer(503, { error: message }));
    await expect(rest.placeOrder({} as never)).rejects.toMatchObject({
      kind: "order_entry_closed",
      status: 503,
      endpoint: "POST /v1/orders",
      message,
    });
  });

  it("the open-order cap of a 429 is readable", async () => {
    const { rest } = client(answer(429, { error: "this account already has 500 orders resting, which is the cap" }));
    await expect(rest.placeOrder({} as never)).rejects.toMatchObject({ kind: "too_many_open_orders", cap: 500 });
  });

  it("no answer at all is a network failure that names the call", async () => {
    const fetch = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    const rest = createVenueRest({ baseUrl: BASE, fetch });
    const error = await rest.markets().catch((e: unknown) => e);
    expect(error).toMatchObject({ kind: "network", endpoint: "GET /v1/markets", status: null });
    expect((error as VenueError).message).toContain("Failed to fetch");
  });

  it("a web page where the gateway should be says so (UX learnings 9.9)", async () => {
    const { rest } = client(answer(200, "<!doctype html><html></html>"));
    await expect(rest.markets()).rejects.toMatchObject({ kind: "malformed", status: 200, message: expect.stringContaining("VENUE_GATEWAY_URL") });
  });

  it("a logged write whose reply cannot be read says it was logged, never that it failed", async () => {
    const { rest } = client(answer(202, { seq: "13", logged: true }));
    const error = await rest.placeOrder({} as never).catch((e: unknown) => e);
    expect(error).toMatchObject({ kind: "malformed", status: 202 });
    expect((error as VenueError).message).toMatch(/was logged \(202\)/);
  });

  it("a gateway page with no reason still says which status it was", async () => {
    const { rest } = client(answer(502, "<html>Bad Gateway</html>"));
    await expect(rest.health()).rejects.toMatchObject({ kind: "server", status: 502, message: "the gateway answered 502 with no reason" });
  });
});

describe("ticker (no endpoint of its own in api.md §3)", () => {
  it("takes the best levels from the book and the last fill from trades, at the older seq", async () => {
    const trade = {
      seq: 19,
      ts_ms: 1759159000000,
      market: "native_local:7",
      price: "1000",
      lots: "2",
      base_amount: "2000000000",
      quote_amount: "2000",
      maker_order_id: 13,
      taker_order_id: 19,
      maker_side: "sell",
      maker: ALICE,
      taker: ALICE,
      maker_fee: "2",
      taker_fee: "4000000",
    };
    const { fetch, rest } = client(
      answer(200, { seq: 27, market: "native_local:7", bids: [{ price: "900", lots: "5" }], asks: [{ price: "1000", lots: "6" }] }),
      answer(200, { seq: 26, market: "native_local:7", trades: [trade] })
    );
    expect(await rest.ticker("native_local:7")).toEqual({
      seq: 26,
      market: "native_local:7",
      bid: "900",
      ask: "1000",
      last_price: "1000",
      last_lots: "2",
    });
    expect(sent(fetch, 0).url).toBe(`${BASE}/v1/markets/native_local:7/book?depth=1`);
    expect(sent(fetch, 1).url).toBe(`${BASE}/v1/markets/native_local:7/trades?limit=1`);
  });

  it("an empty book and no trades are unknowns, not zeros (UX learnings 1.5)", async () => {
    const { rest } = client(
      answer(200, { seq: 3, market: "native_local:7", bids: [], asks: [] }),
      answer(200, { seq: 3, market: "native_local:7", trades: [] })
    );
    expect(await rest.ticker("native_local:7")).toEqual({
      seq: 3,
      market: "native_local:7",
      bid: null,
      ask: null,
      last_price: null,
      last_lots: null,
    });
  });
});
