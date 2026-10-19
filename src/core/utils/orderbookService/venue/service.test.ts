// @vitest-environment node
// Node, not jsdom: under jsdom util-crypto computes SS58 checksums wrongly (two Uint8Array realms).
import { Keyring } from "@polkadot/keyring";
import type { KeyringPair } from "@polkadot/keyring/types";
import { cryptoWaitReady, sr25519Verify } from "@polkadot/util-crypto";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { onStreamReconnected } from "@orderbook/core/helpers/streamHealth";
import { keyElsewhereMessage } from "@/lib/account/backup";
import { otherAccountMessage, tradingKeyMessage, unlockToReadMessage } from "@/lib/account/signingGate";
import { DOMAIN, encodeBulkCancel, encodeCancel, encodeOrder, signingMessage, ss58, toBinding } from "@/venue/codec";
import type { VenueConfig } from "@/venue/config";
import type { HistoryOrder, Market as WireMarket, RestingOrder, Trade as WireTrade } from "@/venue/wire";

import type { Market } from "../types";
import type { ChainReader } from "./chain";
import { createVenueService, orderFields, type AccountOrdersView, type Trader } from "./service";

const G = "0xe28fee3a101456781a10d4904289bff183716d0eaaebed07a990c295be31655c";
const CONFIG: VenueConfig = {
  gatewayUrl: "http://gateway.test",
  wsUrl: "ws://gateway.test",
  rpcUrl: "ws://rpc.test",
  genesisHash: G,
  venueId: 0,
  pallet: "VenueSettlement",
  nativeSymbol: "Unit",
  nativeDecimals: 12,
};
const BINDING = toBinding(G, 0);
const M = "native_local:7";
const TOKEN = `0x${"ab".repeat(32)}`;

const wireMarket = (id: string, enabled = true): WireMarket => {
  const [base, quote] = id.split("_");
  return { id, base, quote, tick: "1", lot: "1000000000", min_notional: "1", maker_fee_bps: 10, taker_fee_bps: 20, enabled };
};

// The app writes addresses in format 88, the gateway in 42: comparisons are by bytes.
const keyring = new Keyring({ type: "sr25519", ss58Format: 88 });
let main: KeyringPair;
let proxy: KeyringPair;
let trader: Trader;
beforeAll(async () => {
  await cryptoWaitReady();
  main = keyring.addFromUri("//Tester1");
  proxy = keyring.addFromUri("//Tester1//proxy");
  trader = { mainAddress: main.address, tradeAddress: proxy.address, pair: () => proxy };
});

const resting = (order_id: number, remaining_lots = "4"): RestingOrder => ({
  order_id,
  market: M,
  side: "sell",
  price: "1000",
  remaining_lots,
  reserved: "4000000000",
  client_id: `0x${"00".repeat(16)}`,
  expires_at_ms: null,
});
const past = (order_id: number, outcome: HistoryOrder["outcome"], filled_lots = "0"): HistoryOrder => ({
  order_id,
  ts_ms: 1_790_000_000_000 + order_id,
  market: M,
  side: "sell",
  price: "1000",
  qty: "6000000000",
  tif: "gtc",
  post_only: false,
  outcome,
  filled_lots,
  client_id: `0x${"00".repeat(16)}`,
});
const fill = (seq: number): WireTrade => ({
  seq,
  ts_ms: 1_759_159_000_000 + seq,
  market: M,
  price: "1500",
  lots: "2",
  base_amount: "2000000000",
  quote_amount: "3000",
  maker_order_id: 13,
  taker_order_id: seq,
  maker_side: "sell",
  maker: ss58(main.address),
  taker: ss58(proxy.address),
  maker_fee: "3",
  taker_fee: "4000000",
});

type Call = { method: string; path: string; query: URLSearchParams; body: Record<string, unknown> | undefined; auth: string | null };
type Route = (call: Call) => [number, unknown];

// A gateway that answers each `METHOD /path` (without /v1) from a table, and records every call.
const state = {
  orders: [resting(13), resting(15), resting(17)],
  history: [past(13, "resting", "2"), past(15, "resting"), past(17, "resting"), past(18, "filled", "6")],
  nonce: 4,
  seq: 30,
  granted: "",
};
const routes: Record<string, Route> = {
  "GET /markets": () => [200, { seq: 1, markets: [wireMarket(M), wireMarket("native_local:8", false), wireMarket("native_local:9")] }],
  "GET /markets/native_local:7/book": () => [200, { seq: 2, market: M, depth: 20, bids: [{ price: "900", lots: "5" }], asks: [{ price: "1500", lots: "1" }] }],
  "GET /markets/native_local:7/trades": () => [200, { seq: 3, market: M, trades: [fill(19), fill(21)] }],
  "POST /auth/challenge": () => [200, { challenge: `0x${"07".repeat(32)}`, expires_at_ms: 9e12, chain_genesis_hash: G, venue_id: 0 }],
  "POST /auth/session": (call) => [200, { token: TOKEN, main: state.granted, proxy: call.body?.proxy, expires_at_ms: 9e12 }],
  // The gateway's max_orders_page is two here, so three resting orders take two pages.
  "GET /orders": (call) => {
    const offset = Number(call.query.get("offset") ?? 0);
    const page = { seq: state.seq, main: state.granted, nonce: state.nonce, total_orders: state.orders.length, offset, limit: 2 };
    return [200, { ...page, orders: state.orders.slice(offset, offset + 2), history: state.history }];
  },
  "GET /balances": () => [200, { seq: 5, main: state.granted, balances: [{ asset: "local:7", free: "100000000", reserved: "1500000" }, { asset: "local:99", free: "1", reserved: "0" }] }],
  "GET /trades": () => [200, { seq: 6, main: state.granted, trades: [fill(19), fill(21)] }],
  "POST /orders": () => [202, { seq: 31, logged: true, rejected: null, outcome: [{ accepted: 31, market: M, side: "buy", lots: "2" }] }],
  "DELETE /orders/13": () => [202, { seq: 32, logged: true, rejected: null, outcome: [{ closed: 13, reason: "Cancelled" }] }],
  "DELETE /orders": () => [202, { seq: 33, logged: true, rejected: null, outcome: [{ bulk_cancelled: 3, market: M }] }],
};
const calls: Call[] = [];
const fakeFetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
  const url = new URL(String(input));
  const headers = (init?.headers ?? {}) as Record<string, string>;
  const call: Call = {
    method: init?.method ?? "GET",
    path: url.pathname.replace(/^\/v1/, ""),
    query: url.searchParams,
    body: init?.body ? JSON.parse(String(init.body)) : undefined,
    auth: headers.authorization ?? null,
  };
  calls.push(call);
  const [status, body] = (routes[`${call.method} ${call.path}`] ?? (() => [404, { error: "no route" }]))(call);
  return new Response(JSON.stringify(body), { status });
});
const called = (method: string, path: string) => calls.filter((c) => c.method === method && c.path === path);

const fakeChain = (): ChainReader => ({
  assetMeta: vi.fn(async (id: bigint) =>
    id === 7n ? { symbol: "VQ", name: "Venue Quote", decimals: 6 } : id === 8n ? { symbol: "VE", name: "Venue Eight", decimals: 6 } : null
  ),
  ownerOf: vi.fn(async () => null),
  proxiesOf: vi.fn(async () => []),
  holdings: vi.fn(async () => new Map()),
});

class FakeSocket {
  static made: FakeSocket[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: unknown) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  constructor(
    readonly url: string,
    readonly token: string | null
  ) {
    FakeSocket.made.push(this);
  }
  close() {}
  send(message: unknown) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
  drop() {
    this.onclose?.({});
  }
}

const service = () =>
  createVenueService({
    config: CONFIG,
    fetch: fakeFetch as typeof fetch,
    chain: fakeChain(),
    transport: (url, token) => new FakeSocket(url, token) as never,
  });
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  // native_local:9 names an asset the chain has no metadata for, and every load says so.
  warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  calls.length = 0;
  fakeFetch.mockClear();
  FakeSocket.made = [];
  state.orders = [resting(13), resting(15), resting(17)];
  state.nonce = 4;
  state.seq = 30;
  state.granted = ss58(main.address);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("the catalogue (api.md §8)", () => {
  it("lists the enabled markets with each asset's symbol and decimals from the chain, once", async () => {
    const venue = service();
    const { markets, assets, lookup } = await venue.markets();
    // native_local:8 is disabled; native_local:9's quote has no metadata on chain.
    expect(markets.map((m) => [m.id, m.name])).toEqual([["native-local:7", "Unit/VQ"]]);
    expect(assets.map((a) => [a.id, a.ticker, a.decimal])).toEqual([["native", "Unit", 12], ["local:7", "VQ", 6], ["local:8", "VE", 6]]);
    expect(lookup.get("native-local:8")?.terms.enabled).toBe(false);
    expect(warn).toHaveBeenCalledWith("[venue] local:9 has no metadata on chain, so its markets are left out");
    await venue.markets();
    expect(called("GET", "/markets")).toHaveLength(1);
  });

  it("asks again after a failed load instead of keeping the failure", async () => {
    const venue = service();
    const markets = routes["GET /markets"];
    routes["GET /markets"] = () => [503, { error: "this venue has stopped" }];
    await expect(venue.markets()).rejects.toMatchObject({ kind: "venue_stopped" });
    routes["GET /markets"] = markets;
    expect((await venue.markets()).markets).toHaveLength(1);
  });
});

describe("market reads (api.md §8)", () => {
  it("shows the book, the newest trade first and the last price in whole tokens", async () => {
    const venue = service();
    // 5 lots of 0.001 Unit at 900 quote units a lot.
    expect(await venue.book("native-local:7")).toEqual({ bids: [["0.9", "0.005"]], asks: [["1.5", "0.001"]] });
    expect(called("GET", "/markets/native_local:7/book")[0].query.get("depth")).toBe("20");
    const trades = await venue.recentTrades("native-local:7", 30);
    expect(trades.map((t) => t.timestamp.getTime())).toEqual([1_759_159_000_021, 1_759_159_000_019]);
    expect(trades[0]).toMatchObject({ price: 1.5, qty: 0.002 });
    expect(await venue.ticker("native-local:7")).toMatchObject({ market: "native-local:7", close: 1.5, open: null });
  });

  it("refuses a market the venue does not list", async () => {
    await expect(service().book("native-local:99")).rejects.toMatchObject({ kind: "invalid" });
  });
});

describe("account reads (api.md §4, §9)", () => {
  it("reads every page of resting orders through one session its trading key signed", async () => {
    const venue = service();
    const view = await venue.account(trader).orders();
    expect(view.open.map((o) => o.orderId)).toEqual(["13", "15", "17"]);
    // Sized from the history row: placed 6 lots, 4 left.
    expect(view.open[0]).toMatchObject({ quantity: "0.006", filledQuantity: "0.002", status: "OPEN", tradeAddress: proxy.address });
    expect(view.history.map((o) => [o.orderId, o.status])).toEqual([["18", "CLOSED"], ["17", "OPEN"], ["15", "OPEN"], ["13", "OPEN"]]);
    expect(called("GET", "/orders").map((c) => c.query.get("offset"))).toEqual([null, "2"]);
    expect(called("GET", "/orders").every((c) => c.auth === `Bearer ${TOKEN}`)).toBe(true);
    const session = called("POST", "/auth/session")[0].body!;
    const signed = signingMessage(DOMAIN.session, BINDING, new Uint8Array(32).fill(7));
    expect(sr25519Verify(signed, session.signature as string, proxy.publicKey)).toBe(true);

    await venue.account(trader).balances();
    expect(called("POST", "/auth/challenge")).toHaveLength(1);
  });

  it("shows balances of the assets it knows, and my side of each fill", async () => {
    const venue = service();
    const balances = await venue.account(trader).balances();
    expect(balances.map((b) => [b.asset.ticker, b.free, b.reserved])).toEqual([["VQ", 100, 1.5]]);
    const trades = await venue.account(trader).trades();
    expect(trades.map((t) => t.tradeId)).toEqual(["21:13:21", "19:13:19"]);
    // main made the fill: it sold, and its fee is in the quote it received.
    expect(trades[0]).toMatchObject({ side: "Ask", fee: 0.000003, price: 1.5, qty: 0.002 });
  });

  it("refuses before asking anything when the wallet would be the signer, or the key is elsewhere", async () => {
    const venue = service();
    const wallet = { ...trader, tradeAddress: trader.mainAddress };
    await expect(venue.account(wallet).orders()).rejects.toMatchObject({ kind: "invalid", message: tradingKeyMessage() });
    await expect(venue.account({ ...trader, pair: () => undefined }).balances()).rejects.toMatchObject({
      message: keyElsewhereMessage(),
    });
    expect(called("POST", "/auth/session")).toHaveLength(0);
  });

  it("refuses a session the chain grants to another account than the one selected", async () => {
    state.granted = ss58(proxy.address);
    await expect(service().account(trader).orders()).rejects.toMatchObject({ message: otherAccountMessage() });
  });

  it("opens a key saved without a password by itself, and asks for the password otherwise", async () => {
    const plain = keyring.addFromJson(proxy.toJson());
    expect(plain.isLocked).toBe(true);
    await service().account({ ...trader, pair: () => plain }).orders();
    expect(plain.isLocked).toBe(false);

    const sealed = keyring.addFromJson(proxy.toJson("secret"));
    const read = service().account({ ...trader, pair: () => sealed }).orders();
    await expect(read).rejects.toMatchObject({ kind: "locked", message: unlockToReadMessage() });
    sealed.unlock("secret");
    await expect(service().account({ ...trader, pair: () => sealed }).orders()).resolves.toBeDefined();
  });
});

describe("a session kept for the tab", () => {
  const storage = () => {
    const items = new Map<string, string>();
    return {
      getItem: (k: string) => items.get(k) ?? null,
      setItem: (k: string, v: string) => void items.set(k, v),
      removeItem: (k: string) => void items.delete(k),
      items,
    };
  };

  it("reads after a reload without the key, until the key is removed", async () => {
    const tab = storage();
    vi.stubGlobal("sessionStorage", tab);
    try {
      await service().account(trader).balances();
      expect([...tab.items.keys()]).toEqual([`venue-session:${G}:0:${ss58(proxy.address)}`]);
      // A fresh service is a reloaded page; the key is locked or elsewhere, and the read still works.
      const reloaded = service();
      await reloaded.account({ ...trader, pair: () => undefined }).balances();
      expect(called("POST", "/auth/challenge")).toHaveLength(1);
      reloaded.forget(trader.tradeAddress);
      expect(tab.items.size).toBe(0);
      await expect(reloaded.account({ ...trader, pair: () => undefined }).balances()).rejects.toMatchObject({
        message: keyElsewhereMessage(),
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("does not lend one account's stored session to another", async () => {
    const tab = storage();
    vi.stubGlobal("sessionStorage", tab);
    try {
      await service().account(trader).balances();
      const other = { ...trader, mainAddress: keyring.addFromUri("//Tester2").address, pair: () => undefined };
      await expect(service().account(other).balances()).rejects.toMatchObject({ message: keyElsewhereMessage() });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("writes (api.md §5, §6)", () => {
  const market = async () => (await service().markets()).markets[0] as Market;

  it("places a limit order of whole lots at a whole tick, signed by the trading key with the next nonce", async () => {
    const venue = service();
    const m = (await venue.markets()).markets[0];
    const reply = await venue.account(trader).place({ market: m, side: "Bid", type: "LIMIT", price: "1.5", amount: 0.002 });
    expect(reply.seq).toBe(31);
    const body = called("POST", "/orders")[0].body!;
    expect(body).toMatchObject({
      main: ss58(main.address),
      proxy: ss58(proxy.address),
      market: M,
      side: "buy",
      order_type: { type: "limit", price: "1500", qty: "2000000000", tif: "gtc", post_only: false },
      nonce: 5,
      expires_at_ms: null,
    });
    const payload = encodeOrder({ ...(body as never), client_id: undefined });
    expect(sr25519Verify(signingMessage(DOMAIN.order, BINDING, payload), body.signature as string, proxy.publicKey)).toBe(true);
    // The next write counts on from the last without asking again.
    await venue.account(trader).cancel("13");
    expect(called("DELETE", "/orders/13")[0].body).toMatchObject({ nonce: 6 });
    expect(called("GET", "/orders")).toHaveLength(1);
  });

  it("sends a market order by its quantity alone", async () => {
    const venue = service();
    const m = (await venue.markets()).markets[0];
    await venue.account(trader).place({ market: m, side: "Ask", type: "MARKET", price: "0", amount: 1 });
    expect(called("POST", "/orders")[0].body).toMatchObject({ side: "sell", order_type: { type: "market", qty: "1000000000000" } });
  });

  it("refuses an amount off the lot or a price off the tick before signing anything", async () => {
    const m = await market();
    const { terms } = (await service().markets()).lookup.get(m.id)!;
    expect(() => orderFields({ market: m, side: "Bid", type: "LIMIT", price: "1", amount: 0.0015 }, terms)).toThrow(
      "The amount must be a whole multiple of 0.001 Unit."
    );
    expect(() => orderFields({ market: m, side: "Bid", type: "LIMIT", price: "1.0005", amount: 1 }, terms)).toThrow(
      "The price must be a whole multiple of 0.001 VQ."
    );
    // A whole number of quote units a lot, and still off a tick of 5 units.
    expect(() => orderFields({ market: m, side: "Bid", type: "LIMIT", price: "1.001", amount: 1 }, { ...terms, tick: 5n })).toThrow(
      "The price must be a whole multiple of 0.005 VQ."
    );
    expect(orderFields({ market: m, side: "Bid", type: "LIMIT", price: "1.005", amount: 1 }, { ...terms, tick: 5n }).order_type).toMatchObject({
      price: 1005n,
    });
    expect(() => orderFields({ market: m, side: "Bid", type: "LIMIT", price: "1", amount: 0 }, terms)).toThrow("Enter an amount above zero.");
    expect(() => orderFields({ market: m, side: "Bid", type: "LIMIT", price: "0", amount: 1 }, terms)).toThrow("Enter a price above zero.");
    await expect(service().account(trader).place({ market: m, side: "Bid", type: "LIMIT", price: "1", amount: 0.0015 })).rejects.toMatchObject({
      kind: "invalid",
    });
    expect(called("POST", "/orders")).toHaveLength(0);
  });

  it("turns a logged rejection into the core's reason, never a success", async () => {
    const m = await market();
    const placed = routes["POST /orders"];
    routes["POST /orders"] = () => [202, { seq: 31, logged: true, rejected: "InsufficientFunds", outcome: [{ rejected: "InsufficientFunds", seq: 31 }] }];
    await expect(service().account(trader).place({ market: m, side: "Bid", type: "LIMIT", price: "1", amount: 1 })).rejects.toMatchObject({
      kind: "rejected",
      message: "Your trading balance does not cover this order.",
    });
    routes["POST /orders"] = placed;
  });

  it("asks for the nonce again and retries once when the gateway has seen it", async () => {
    const m = await market();
    const placed = routes["POST /orders"];
    let first = true;
    routes["POST /orders"] = (call) => {
      if (!first) return placed(call);
      first = false;
      state.nonce = 9;
      return [409, { error: "the nonce must be greater than the last one this account used" }];
    };
    await service().account(trader).place({ market: m, side: "Bid", type: "LIMIT", price: "1", amount: 1 });
    expect(called("POST", "/orders").map((c) => c.body?.nonce)).toEqual([5, 10]);
    routes["POST /orders"] = placed;
  });

  it("cancels one order by its id, and every order of one market", async () => {
    const venue = service();
    await venue.account(trader).cancel("13");
    const one = called("DELETE", "/orders/13")[0].body!;
    const cancel = encodeCancel({ main: main.address, proxy: proxy.address, order_id: 13, nonce: one.nonce as number });
    expect(sr25519Verify(signingMessage(DOMAIN.cancel, BINDING, cancel), one.signature as string, proxy.publicKey)).toBe(true);

    await venue.account(trader).cancelAll("native-local:7");
    const all = called("DELETE", "/orders")[0].body!;
    expect(all).toMatchObject({ market: M, nonce: (one.nonce as number) + 1 });
    const bulk = encodeBulkCancel({ main: main.address, proxy: proxy.address, market: M, nonce: all.nonce as number });
    expect(sr25519Verify(signingMessage(DOMAIN.bulkCancel, BINDING, bulk), all.signature as string, proxy.publicKey)).toBe(true);
  });
});

describe("streams (api.md §12)", () => {
  it("shows the book, the trades and every ticker in whole tokens once the markets are known", async () => {
    const venue = service();
    await venue.markets();
    const onBook = vi.fn();
    const onTrades = vi.fn();
    const onTickers = vi.fn();
    const streams = [
      venue.watch.book("native-local:7", onBook),
      venue.watch.trades("native-local:7", onTrades),
      venue.watch.tickers(onTickers),
    ];
    const [book, trades, ticker] = FakeSocket.made;
    expect(FakeSocket.made.map((s) => s.url)).toEqual([
      "ws://gateway.test/v1/ws/book?market=native_local:7",
      "ws://gateway.test/v1/ws/trades?market=native_local:7",
      "ws://gateway.test/v1/ws/ticker",
    ]);
    book.send({ stream: "book", seq: 9, market: M, bids: [{ price: "900", lots: "5" }], asks: [] });
    trades.send({ stream: "trades", seq: 21, market: M, trades: [fill(19), fill(21)] });
    ticker.send({ stream: "ticker", seq: 22, tickers: [{ market: M, bid: "900", ask: null, last_price: "1500", last_lots: "2" }] });
    expect(onBook).toHaveBeenLastCalledWith({ bids: [["0.9", "0.005"]], asks: [] });
    expect(onTrades.mock.calls[0][0].map((t: { timestamp: Date }) => t.timestamp.getTime())).toEqual([1_759_159_000_021, 1_759_159_000_019]);
    expect(onTickers.mock.calls[0][0]).toEqual([expect.objectContaining({ market: "native-local:7", close: 1.5 })]);
    streams.forEach((s) => s.close());
  });

  it("reads GET /orders when the orders stream moves past what is shown, and only then", async () => {
    const venue = service();
    const views: AccountOrdersView[] = [];
    const stream = venue.watch.orders(trader, (view) => views.push(view));
    await vi.waitFor(() => expect(FakeSocket.made).toHaveLength(1));
    const socket = FakeSocket.made[0];
    expect(socket.url).toBe("ws://gateway.test/v1/ws/orders");
    expect(socket.token).toBe(TOKEN);
    socket.send({ stream: "orders", seq: 30, main: state.granted, orders: [] });
    await vi.waitFor(() => expect(views.map((v) => v.seq)).toEqual([30]));
    expect(views[0].open).toHaveLength(3);
    const reads = called("GET", "/orders").length;
    // A message the page already reflects costs nothing.
    socket.send({ stream: "orders", seq: 30, main: state.granted, orders: [resting(13)] });
    await flush();
    expect(called("GET", "/orders")).toHaveLength(reads);
    state.seq = 32;
    state.orders = [resting(13, "1")];
    socket.send({ stream: "orders", seq: 32, main: state.granted, orders: [resting(13, "1")] });
    await vi.waitFor(() => expect(views.map((v) => v.seq)).toEqual([30, 32]));
    expect(views[1].open.map((o) => o.filledQuantity)).toEqual(["0.005"]);
    // 15 and 17 rested at entry and rest no longer, with no fill: their history row is corrected.
    expect(views[1].history.map((o) => [o.orderId, o.status])).toEqual([
      ["18", "CLOSED"],
      ["17", "CANCELLED"],
      ["15", "CANCELLED"],
      ["13", "OPEN"],
    ]);
    stream.close();
  });

  it("shows the balances stream in whole tokens, and says once when a stream has stopped for good", async () => {
    const venue = service();
    await venue.markets();
    const onBalances = vi.fn();
    const stream = venue.watch.balances(trader, onBalances);
    await vi.waitFor(() => expect(FakeSocket.made).toHaveLength(1));
    FakeSocket.made[0].send({ stream: "balances", seq: 5, main: state.granted, balances: [{ asset: "local:7", free: "2000000", reserved: "0" }] });
    expect(onBalances).toHaveBeenLastCalledWith([expect.objectContaining({ free: 2, reserved: 0 })]);
    stream.close();

    const onFailure = vi.fn();
    const wallet = { ...trader, tradeAddress: trader.mainAddress };
    const refused = venue.watch.balances(wallet, onBalances, onFailure);
    await vi.waitFor(() => expect(onFailure).toHaveBeenCalledTimes(1));
    expect(onFailure.mock.calls[0][0]).toMatchObject({ message: tradingKeyMessage() });
    refused.close();
  });

  it("announces streams back after a drop once, so what no stream carries is read again", async () => {
    const venue = service();
    await venue.markets();
    vi.useFakeTimers();
    const reconnected = vi.fn();
    const stop = onStreamReconnected(reconnected);
    const streams = [venue.watch.book("native-local:7", () => undefined), venue.watch.tickers(() => undefined)];
    const book = { stream: "book", seq: 9, market: M, bids: [], asks: [] };
    const tickers = { stream: "ticker", seq: 9, tickers: [] };
    // The newest socket of each stream: the backoff's jitter decides which reconnects first.
    const socketOf = (name: string) => [...FakeSocket.made].reverse().find((s) => s.url.includes(`/ws/${name}`))!;
    socketOf("book").send(book);
    socketOf("ticker").send(tickers);
    socketOf("book").drop();
    socketOf("ticker").drop();
    // The backoff's first wait is at most two seconds.
    await vi.advanceTimersByTimeAsync(2_000);
    expect(FakeSocket.made).toHaveLength(4);
    socketOf("book").send(book);
    socketOf("ticker").send(tickers);
    expect(reconnected).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(reconnected).toHaveBeenCalledTimes(1);
    stop();
    streams.forEach((s) => s.close());
    vi.useRealTimers();
  });
});
