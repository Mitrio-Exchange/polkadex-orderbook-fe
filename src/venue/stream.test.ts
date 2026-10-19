// @vitest-environment node
// Node, not jsdom: under jsdom util-crypto computes SS58 checksums wrongly (two Uint8Array realms).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { VenueError } from "./errors";
import {
  SILENCE_MS,
  browserTransport,
  headerTransport,
  openStream,
  readOnce,
  reduce,
  streamUrl,
  type StreamOptions,
  type StreamState,
  type StreamView,
} from "./stream";
import type { StreamData, StreamName, Trade } from "./wire";

const M = "native_local:7";
const ALICE = "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY";
const WS = "ws://127.0.0.1:8081";

const book = (seq: number, bid = "900"): StreamData["book"] => ({ seq, market: M, bids: [{ price: bid, lots: "1" }], asks: [] });
const fill = (seq: number, maker: number, taker = seq): Trade => ({
  seq,
  ts_ms: 1_700_000_000_000 + seq,
  market: M,
  price: "1000",
  lots: "1",
  base_amount: "1000000000",
  quote_amount: "1000",
  maker_order_id: maker,
  taker_order_id: taker,
  maker_side: "sell",
  maker: ALICE,
  taker: ALICE,
  maker_fee: "1",
  taker_fee: "1",
});
const ticker = (market: string, bid: string | null) => ({ market, bid, ask: null, last_price: null, last_lots: null });

describe("reduce: the sequence rule of api.md §12", () => {
  it("a whole-state message replaces an older state, and a stale one changes nothing", () => {
    const first = reduce("book", null, book(10), true);
    expect(first).toEqual(book(10));
    const newer = reduce("book", first, book(12, "901"), false);
    expect(newer.bids[0].price).toBe("901");
    expect(reduce("book", newer, book(11, "899"), false)).toBe(newer);
    expect(reduce("book", newer, book(12, "902"), false).bids[0].price).toBe("902");
  });

  it("a connection's snapshot replaces the state even when its seq is lower", () => {
    expect(reduce("book", book(50), book(40), true)).toEqual(book(40));
  });

  it("orders on the all-markets ticker per market, so one market's news never hides another's", () => {
    const N = "local:1_local:2";
    const start = reduce("ticker", null, { seq: 5, tickers: [ticker(M, "1"), ticker(N, "2")] }, true);
    const moved = reduce("ticker", start, { seq: 9, tickers: [ticker(M, "3")] }, false);
    expect(moved.tickers[M]).toMatchObject({ bid: "3", seq: 9 });
    expect(moved.tickers[N]).toMatchObject({ bid: "2", seq: 5 });
    const late = reduce("ticker", moved, { seq: 7, tickers: [ticker(M, "0"), ticker(N, "4")] }, false);
    expect(late.tickers[M]).toMatchObject({ bid: "3", seq: 9 });
    expect(late.tickers[N]).toMatchObject({ bid: "4", seq: 7 });
    expect(moved.tickers[N].bid).toBe("2");
  });

  it("merges fills by identity in log order; two fills of one entry are two fills", () => {
    const start = reduce("trades", null, { seq: 20, market: M, trades: [fill(19, 1), fill(20, 2)] }, true);
    const two = reduce("trades", start, { seq: 21, market: M, trades: [fill(21, 3), fill(21, 4)] }, false);
    expect(two.trades.map((t) => [t.seq, t.maker_order_id])).toEqual([[19, 1], [20, 2], [21, 3], [21, 4]]);
    expect(reduce("trades", two, { seq: 21, market: M, trades: [fill(21, 3)] }, false)).toBe(two);
    const resync = reduce("trades", two, { seq: 22, market: M, trades: [fill(20, 2), fill(21, 4), fill(22, 5)] }, false);
    expect(resync.trades.map((t) => t.seq)).toEqual([19, 20, 21, 21, 22]);
  });

  it("keeps the newest fills and drops the oldest past the cap (UX learnings 4.6)", () => {
    let state: StreamState["trades"] | null = null;
    for (let seq = 1; seq <= 7; seq += 1) state = reduce("trades", state, { seq, market: M, trades: [fill(seq, seq)] }, seq === 1, 5);
    expect(state?.trades.map((t) => t.seq)).toEqual([3, 4, 5, 6, 7]);
  });
});

describe("streamUrl (api.md §12)", () => {
  it("names the stream under /v1/ws and the market where one belongs", () => {
    expect(streamUrl(`${WS}/`, "book", M)).toBe(`${WS}/v1/ws/book?market=${M}`);
    expect(streamUrl(WS, "ticker")).toBe(`${WS}/v1/ws/ticker`);
    expect(streamUrl(WS, "orders")).toBe(`${WS}/v1/ws/orders`);
  });

  it("refuses a per-market stream without one, and an account stream with one, which would match nothing", () => {
    expect(() => streamUrl(WS, "trades")).toThrow(VenueError);
    expect(() => streamUrl(WS, "balances", M)).toThrow(VenueError);
    expect(() => streamUrl(WS, "book", "native-local:7")).toThrow(VenueError);
  });
});

class FakeSocket {
  static made: FakeSocket[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: unknown) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  closed = false;

  constructor(
    readonly url: string,
    readonly token: string | null
  ) {
    FakeSocket.made.push(this);
  }

  close() {
    this.closed = true;
  }

  send(message: unknown) {
    this.onmessage?.({ data: typeof message === "string" ? message : JSON.stringify(message) });
  }

  drop() {
    this.onerror?.({});
    this.onclose?.({});
  }
}

const transport = (url: string, token: string | null) => new FakeSocket(url, token) as never;
const latest = () => FakeSocket.made[FakeSocket.made.length - 1];
const delay = vi.fn((attempt: number) => 1_000 * 2 ** Math.min(attempt, 5));

const open = <N extends StreamName>(name: N, extra: Partial<StreamOptions<N>> = {}) => {
  const views: StreamView<N>[] = [];
  const stream = openStream<N>({
    name,
    url: streamUrl(WS, name, name === "book" || name === "trades" ? M : undefined),
    transport,
    delay,
    onChange: (view) => views.push(view),
    ...extra,
  });
  return { stream, views, last: () => views[views.length - 1] };
};

describe("openStream: reconnect and resync (api.md §12, UX learnings 7.2e)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeSocket.made = [];
    delay.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("is live on its snapshot, drops a stale update, and comes back with a fresh snapshot after a drop", async () => {
    const { stream, views, last } = open("book");
    expect(stream.view().status).toBe("connecting");
    expect(latest().url).toBe(`${WS}/v1/ws/book?market=${M}`);
    latest().send({ stream: "book", ...book(10) });
    expect(last()).toMatchObject({ status: "live", stale: false, state: book(10) });
    latest().send({ stream: "book", ...book(12, "901") });
    const seen = views.length;
    latest().send({ stream: "book", ...book(11, "899") });
    expect(views.length).toBe(seen);

    latest().drop();
    expect(last()).toMatchObject({ status: "reconnecting", stale: true, state: book(12, "901") });
    expect(last().error?.kind).toBe("network");
    expect(FakeSocket.made).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(FakeSocket.made).toHaveLength(2);
    latest().send({ stream: "book", ...book(15, "905") });
    expect(last()).toMatchObject({ status: "live", stale: false, error: null, state: book(15, "905") });
  });

  it("never gives up, waits as the backoff says, and starts the backoff again once live", async () => {
    open("book");
    for (let i = 0; i < 12; i += 1) {
      latest().drop();
      await vi.advanceTimersByTimeAsync(delay.mock.results[i].value as number);
    }
    expect(FakeSocket.made).toHaveLength(13);
    expect(delay.mock.calls.map(([attempt]) => attempt)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    latest().send({ stream: "book", ...book(3) });
    latest().drop();
    expect(delay).toHaveBeenLastCalledWith(0);
  });

  it("resynchronises a lagged stream with the matching GET, once while it is pending", async () => {
    let answer: (value: StreamData["book"]) => void = () => undefined;
    const resync = vi.fn(() => new Promise<StreamData["book"]>((resolve) => (answer = resolve)));
    const { last } = open("book", { resync });
    latest().send({ stream: "book", ...book(10) });
    latest().send({ stream: "book", lagged: 40 });
    latest().send({ stream: "book", lagged: 2 });
    expect(last().stale).toBe(true);
    expect(resync).toHaveBeenCalledTimes(1);
    answer(book(51, "951"));
    await vi.advanceTimersByTimeAsync(0);
    expect(last()).toMatchObject({ stale: false, state: book(51, "951") });
  });

  it("reopens a stream that has no matching GET, the ticker, at once", () => {
    const { last } = open("ticker");
    latest().send({ stream: "ticker", seq: 4, tickers: [ticker(M, "1")] });
    const before = latest();
    before.send({ stream: "ticker", lagged: 9 });
    expect(before.closed).toBe(true);
    expect(FakeSocket.made).toHaveLength(2);
    expect(last()).toMatchObject({ status: "reconnecting", stale: true });
    latest().send({ stream: "ticker", seq: 13, tickers: [ticker(M, "2")] });
    expect(last()).toMatchObject({ status: "live", stale: false });
    expect(last().state?.tickers[M]).toMatchObject({ bid: "2", seq: 13 });
  });

  it("drops a message it cannot read, says so once, and keeps going", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { last } = open("book");
    latest().send({ stream: "book", ...book(10) });
    latest().send("{");
    latest().send({ stream: "book", seq: "11", market: M, bids: [], asks: [] });
    latest().send({ stream: "ticker", seq: 12, tickers: [] });
    latest().send({ stream: "book", ...book(13, "913") });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain("book stream");
    expect(last()).toMatchObject({ status: "live", state: book(13, "913") });
  });

  it("reconnects even when a listener throws as it is told of the drop", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { stream } = open("book", {
      onChange: (view) => {
        if (view.status === "reconnecting") throw new Error("a listener's own bug");
      },
    });
    latest().send({ stream: "book", ...book(10) });
    latest().drop();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(FakeSocket.made).toHaveLength(2);
    expect(error).toHaveBeenCalled();
    latest().send({ stream: "book", ...book(11) });
    expect(stream.view()).toMatchObject({ status: "live", state: book(11) });
  });

  it("stops for good when closed", async () => {
    const { stream, last } = open("book");
    const socket = latest();
    socket.send({ stream: "book", ...book(10) });
    stream.close();
    expect(socket.closed).toBe(true);
    expect(last().status).toBe("closed");
    socket.drop();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeSocket.made).toHaveLength(1);
  });
});

describe("openStream: the account streams (api.md §4, §12)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeSocket.made = [];
    delay.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("asks for a token before every connection and hands it to the transport", async () => {
    const token = vi.fn().mockResolvedValueOnce("t1").mockResolvedValueOnce("t2");
    open("balances", { token });
    await vi.advanceTimersByTimeAsync(0);
    expect(latest()).toMatchObject({ url: `${WS}/v1/ws/balances`, token: "t1" });
    latest().drop();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(latest().token).toBe("t2");
  });

  it("names the token of a connection that ended before its first message, so it is replaced", async () => {
    const token = vi.fn().mockResolvedValueOnce("t1").mockResolvedValueOnce("t2").mockResolvedValueOnce("t3");
    open("orders", { token });
    await vi.advanceTimersByTimeAsync(0);
    // Refused at the upgrade: nothing was heard on t1.
    latest().drop();
    await vi.advanceTimersByTimeAsync(1_000);
    latest().send({ stream: "orders", seq: 3, main: ALICE, orders: [] });
    // Dropped after its snapshot: t2 worked, so nothing is named.
    latest().drop();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(token.mock.calls).toEqual([[undefined], ["t1"], [undefined]]);
  });

  it("retries on an error alone, which is all Node's own WebSocket sends after a refused upgrade", async () => {
    const { last } = open("balances", { token: async () => "t1" });
    await vi.advanceTimersByTimeAsync(0);
    latest().onerror?.({});
    expect(latest().closed).toBe(true);
    expect(last()).toMatchObject({ status: "connecting", error: { kind: "network" } });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(FakeSocket.made).toHaveLength(2);
  });

  it("retries a token that failed for a passing reason, and stops on a final one", async () => {
    const token = vi
      .fn()
      .mockRejectedValueOnce(new VenueError({ kind: "network", message: "no answer" }))
      .mockRejectedValueOnce(new VenueError({ kind: "unregistered_proxy", message: "removed" }));
    const { last } = open("orders", { token });
    await vi.advanceTimersByTimeAsync(0);
    expect(last()).toMatchObject({ status: "connecting" });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(last()).toMatchObject({ status: "failed", error: { kind: "unregistered_proxy" } });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(token).toHaveBeenCalledTimes(2);
    expect(FakeSocket.made).toHaveLength(0);
  });

  it("in a browser, carries the token as the subprotocol list venue-session, <token>", async () => {
    const opened: unknown[][] = [];
    vi.stubGlobal(
      "WebSocket",
      class {
        constructor(...args: unknown[]) {
          opened.push(args);
        }
        close() {}
      }
    );
    try {
      open("orders", { token: async () => "0xab", transport: browserTransport });
      open("book", { transport: browserTransport });
      await vi.advanceTimersByTimeAsync(0);
    } finally {
      vi.unstubAllGlobals();
    }
    expect(opened).toEqual([[`${WS}/v1/ws/book?market=${M}`], [`${WS}/v1/ws/orders`, ["venue-session", "0xab"]]]);
  });

  it("outside a browser, carries the token in the authorization header", () => {
    const opened: unknown[][] = [];
    const Socket = class {
      constructor(...args: unknown[]) {
        opened.push(args);
      }
    } as never;
    headerTransport(Socket)(`${WS}/v1/ws/balances`, "0xab");
    headerTransport(Socket)(`${WS}/v1/ws/ticker`, null);
    expect(opened).toEqual([
      [`${WS}/v1/ws/balances`, { headers: { authorization: "Bearer 0xab" } }],
      [`${WS}/v1/ws/ticker`, { headers: {} }],
    ]);
  });
});

describe("readOnce: a stream's snapshot as a read", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeSocket.made = [];
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const withdrawals = { stream: "withdrawals", seq: 9, main: ALICE, withdrawals: [], pending: [] };

  it("gives the first message and closes the socket", async () => {
    const read = readOnce({ name: "withdrawals", url: streamUrl(WS, "withdrawals"), transport, token: async () => "t1" });
    await vi.advanceTimersByTimeAsync(0);
    expect(latest()).toMatchObject({ url: `${WS}/v1/ws/withdrawals`, token: "t1" });
    latest().send(withdrawals);
    await expect(read).resolves.toEqual({ seq: 9, main: ALICE, withdrawals: [], pending: [] });
    expect(latest().closed).toBe(true);
  });

  it("ends on the first error, so a locked key is said at once rather than retried", async () => {
    const locked = new VenueError({ kind: "locked", message: "Unlock your trading account" });
    const read = readOnce({ name: "withdrawals", url: streamUrl(WS, "withdrawals"), transport, token: async () => Promise.reject(locked) });
    await expect(read).rejects.toBe(locked);
    expect(FakeSocket.made).toHaveLength(0);
  });

  it("gives up on a stream that says nothing", async () => {
    const read = expect(readOnce({ name: "withdrawals", url: streamUrl(WS, "withdrawals"), transport }, 5_000)).rejects.toMatchObject({
      kind: "network",
    });
    await vi.advanceTimersByTimeAsync(5_000);
    await read;
    expect(latest().closed).toBe(true);
  });
});

describe("openStream: heartbeats and silence", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeSocket.made = [];
    delay.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("takes a heartbeat as life, changing nothing, on any stream", () => {
    const { views, last } = open("book");
    latest().send({ stream: "book", ...book(10) });
    const seen = views.length;
    latest().send({ stream: "heartbeat", seq: 12 });
    expect(views.length).toBe(seen);
    expect(last()).toMatchObject({ status: "live", state: book(10) });
  });

  it("reconnects after 45 s without any message, and not while heartbeats come", async () => {
    const { last } = open("book");
    latest().send({ stream: "book", ...book(10) });
    for (let i = 0; i < 4; i += 1) {
      await vi.advanceTimersByTimeAsync(15_000);
      latest().send({ stream: "heartbeat", seq: 10 });
    }
    expect(FakeSocket.made).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(SILENCE_MS - 1);
    expect(FakeSocket.made).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(FakeSocket.made[0].closed).toBe(true);
    expect(last()).toMatchObject({ status: "reconnecting", stale: true, error: { kind: "network" } });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(FakeSocket.made).toHaveLength(2);
  });

  it("gives up on a socket that never says anything, snapshot included", async () => {
    open("ticker");
    await vi.advanceTimersByTimeAsync(SILENCE_MS + 1_000);
    expect(FakeSocket.made).toHaveLength(2);
    expect(FakeSocket.made[0].closed).toBe(true);
  });
});
