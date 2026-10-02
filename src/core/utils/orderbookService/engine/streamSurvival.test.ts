import { describe, it, expect, vi, afterEach } from "vitest";
import { Subject } from "rxjs";

// Through the service index, as the app loads it. Importing the class module
// first walks an import cycle (strategy -> helpers -> service index -> new
// strategy()) and constructs the class before it is defined.
import "../index";
import { GraphQLWebSocketSubscriptions } from "./newSubscriptionStrategy";

/*
 * One event naming an unknown asset or market must cost ONE event, not the
 * stream. These mappers used to throw inside rxjs `map`, which terminates the
 * observable and unsubscribes the websocket: live balances, trades or
 * transactions stopped for the rest of the session, silently.
 *
 * Driven through the real class; only the socket is faked.
 */

const PDEX = { id: "PDEX", ticker: "PDEX" };
const MARKET = { id: "PDEX-1", name: "PDEXUSDT" };

const setup = () => {
  const socket = new Subject<unknown>();
  const subs = new GraphQLWebSocketSubscriptions({} as never) as any;
  subs._isReady = true;
  subs._assetList = [PDEX];
  subs._marketList = [MARKET];
  subs.createSubscription = () => socket.asObservable();
  const send = (event: Record<string, unknown>) =>
    socket.next({ data: { websocket_streams: { data: JSON.stringify(event) } } });
  return { subs, send, socket };
};

afterEach(() => vi.restoreAllMocks());

describe("live streams survive an event for something unknown", () => {
  it("balances: keeps delivering after an unknown asset", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { subs, send } = setup();
    const got: unknown[] = [];
    const sub = subs.subscribeBalances("addr", (b: unknown) => got.push(b));

    send({ type: "SetBalance", asset: { asset: "999" }, free: "1", reserved: "0" });
    send({ type: "SetBalance", asset: { asset: "PDEX" }, free: "5", reserved: "0" });

    expect(sub.closed).toBe(false);
    expect(got).toEqual([{ asset: PDEX, free: 5, reserved: 0 }]);
  });

  it("balances: a payload with no asset at all is dropped too", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { subs, send } = setup();
    const got: unknown[] = [];
    const sub = subs.subscribeBalances("addr", (b: unknown) => got.push(b));
    send({ type: "SetBalance", free: "1", reserved: "0" });
    send({ type: "SetBalance", asset: { asset: "PDEX" }, free: "2", reserved: "0" });
    expect(sub.closed).toBe(false);
    expect(got).toHaveLength(1);
  });

  it("user trades: keeps delivering after an unknown market", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { subs, send } = setup();
    const got: any[] = [];
    const sub = subs.subscribeUserTrades("addr", (t: unknown) => got.push(t));
    const trade = { type: "TradeFormat", p: "1", q: "2", vq: "2", t: 1, trade_id: "x", s: "Bid" };

    send({ ...trade, m: "NOPE-2" });
    send({ ...trade, m: "PDEX-1" });

    expect(sub.closed).toBe(false);
    expect(got).toHaveLength(1);
    expect(got[0].market).toBe(MARKET);
  });

  it("transactions: keeps delivering after an unknown asset", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { subs, send } = setup();
    const got: any[] = [];
    const sub = subs.subscribeTransactions("addr", (t: unknown) => got.push(t));
    const tx = { type: "SetTransaction", txn_type: "DEPOSIT", amount: "1", status: "CONFIRMED", stid: 1 };

    send({ ...tx, asset: "999" });
    send({ ...tx, asset: "PDEX" });

    expect(sub.closed).toBe(false);
    expect(got).toHaveLength(1);
    expect(got[0].asset).toBe(PDEX);
  });

  it("says what it dropped, once per event", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { subs, send } = setup();
    subs.subscribeBalances("addr", () => {});
    send({ type: "SetBalance", asset: { asset: "999" }, free: "1", reserved: "0" });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toMatch(/unknown asset 999/);
  });
});
