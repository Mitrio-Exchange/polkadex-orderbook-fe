// @vitest-environment node
// Node, not jsdom: under jsdom util-crypto computes SS58 checksums wrongly (two Uint8Array realms).
import { keyFromPair } from "@/venue/signer";
import { Keyring } from "@polkadot/keyring";
import type { KeyringPair } from "@polkadot/keyring/types";
import { hexToU8a, u8aToHex, u8aWrapBytes } from "@polkadot/util";
import { cryptoWaitReady, sr25519Verify } from "@polkadot/util-crypto";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { onStreamReconnected } from "@orderbook/core/helpers/streamHealth";
import { describeCancelError } from "@/lib/orders/cancellable";
import { keyElsewhereMessage } from "@/lib/account/backup";
import { otherAccountMessage, tradingKeyMessage, unlockToReadMessage } from "@/lib/account/signingGate";
import { VenueError, rejection, refusal } from "@/venue/errors";
import { ORDER_READINESS_MAX_AGE_MS } from "@/lib/trade/orderReadiness";
import { orderFailureText, plainReason } from "@/lib/trade/orderFailure";
import { SEND_TO_WALLET } from "@/copy/sendToWallet";
import { SIMPLE_TRADE } from "@/copy/simpleTrade";
import { ORDER_OPTIONS } from "@/copy/orderOptions";
import { amountStepMessage, failureOf, priceStepMessage } from "./service";
import { withBrowserOrderLock, type OrderLock } from "@/venue/orderJournal";
import { makeCancelJournal } from "@/venue/cancelJournal";
import {
  DOMAIN,
  accountBytes,
  assetBytes,
  encodeBulkCancel,
  encodeCancel,
  encodeOrder,
  encodeWithdraw,
  signingMessage,
  ss58,
  toBinding,
} from "@/venue/codec";
import { concat, u128, u32, u64 } from "@/venue/scale";
import type { VenueConfig } from "@/venue/config";
import type { HistoryOrder, Market as WireMarket, RestingOrder, Trade as WireTrade } from "@/venue/wire";

import type { Market } from "../types";
import type { ChainCalls, ChainReader, ClaimRecord } from "./chain";
import type { ExitRecord } from "@/venue/exitGate";
import { EXIT_REFUSALS } from "@/venue/errors";
import { EXIT_STATUS } from "@/copy/exitStatus";
import { createVenueService, orderFields, walletKey, type AccountOrdersView, type Trader } from "./service";

const G = "0xe28fee3a101456781a10d4904289bff183716d0eaaebed07a990c295be31655c";

describe("screen error evidence", () => {
  it("preserves a logged refusal's name even when its sentence changes", () => {
    expect(failureOf(rejection("ProxyExpired", "POST /v1/orders"))).toMatchObject({
      kind: "rejected", reason: "ProxyExpired", status: 202,
    });
    expect(failureOf(refusal(403, { error: "new wording", reason: "order_notional_exceeded" }, "POST /v1/orders")))
      .toMatchObject({ kind: "order_notional_exceeded", reason: "order_notional_exceeded", status: 403 });
  });

  it("does not invent a refusal name for a local or unexpected failure", () => {
    expect(failureOf(new VenueError({ kind: "network", message: "lost reply" })))
      .toMatchObject({ kind: "network", reason: null, status: null });
    expect(failureOf(new Error("private diagnostic")))
      .toEqual({ kind: "unknown", message: "", reason: null, status: null });
  });
});

describe("recoverable single-order stops", () => {
  it("releases the browser lock after a stuck cancel and ignores its late reply", async () => {
    const storage = memoryStorage(); const held = new Set<string>();
    const lock: OrderLock = async (key, action) => {
      if (held.has(key)) throw Error("busy"); held.add(key);
      try { return await action(); } finally { held.delete(key); }
    };
    const account = service(storage, lock).account(trader);
    let release!: () => void;
    fakeFetch.mockImplementation(async (input, init) => {
      if (init?.method === "DELETE") await new Promise<void>(resolve => { release = resolve; });
      return answerFetch(input, init);
    });
    const stop = new AbortController(); const pending = account.cancel("13", { signal: stop.signal });
    const rejected = expect(pending).rejects.toThrow();
    await vi.waitFor(() => expect(release).toBeTypeOf("function"));
    stop.abort(Error("deadline"));
    await vi.waitFor(() => expect(held.size).toBe(0));
    await rejected; expect(account.cancelAttempts()[0].state).toBe("pending");
    release(); await flush(); await flush();
    expect(account.cancelAttempts()[0].state).toBe("pending");
  });
  it.each(["before", "POST /auth/challenge", "POST /auth/session", "GET /orders"])(
    "retires a saved stop check resolved at %s", async phase => {
      const storage = memoryStorage();
      const journal = makeCancelJournal({ genesisHash: G, venueId: 0, main: main.address, storage });
      const attempt = journal.begin(13, 1000);
      const account = service(storage).account(trader);
      const sign = vi.spyOn(proxy, "sign");
      const finish = () => journal.finish(attempt.id, "refused");
      const previous = routes[phase];
      if (phase === "before") finish();
      else routes[phase] = call => { finish(); return previous(call); };
      try {
        await expect(account.checkCancelAttempt(attempt.id)).rejects.toThrow();
        expect(sign).toHaveBeenCalledTimes(phase === "before" || phase === "POST /auth/challenge" ? 0 : 1);
        expect(called("POST", "/auth/challenge")).toHaveLength(phase === "before" ? 0 : 1);
        expect(called("POST", "/auth/session")).toHaveLength(phase === "GET /orders" || phase === "POST /auth/session" ? 1 : 0);
        expect(called("GET", "/orders")).toHaveLength(phase === "GET /orders" ? 1 : 0);
        expect(journal.read()[0]).toMatchObject({ state: "refused", acknowledged: false });
        expect(calls.some(call => call.method === "DELETE")).toBe(false);
      } finally { if (phase !== "before") routes[phase] = previous; }
    },
  );
  it.each([{ orderId: 16 }, { createdAt: 1100 }])("does not sign a check for replaced metadata %j", async change => {
    const storage = memoryStorage();
    const journal = makeCancelJournal({ genesisHash: G, venueId: 0, main: main.address, storage });
    const attempt = journal.begin(13, 1000);
    const previous = routes["POST /auth/challenge"];
    routes["POST /auth/challenge"] = call => {
      storage.setItem(journal.key, JSON.stringify({ version: 1, attempts: [{ ...attempt, ...change }] }));
      return previous(call);
    };
    const sign = vi.spyOn(proxy, "sign");
    try {
      await expect(service(storage).account(trader).checkCancelAttempt(attempt.id)).rejects.toThrow();
      expect(sign).not.toHaveBeenCalled();
      expect(called("GET", "/orders")).toHaveLength(0);
    } finally { routes["POST /auth/challenge"] = previous; }
  });
  it("does not sign a late read challenge after a recovery check is aborted", async () => {
    const storage = memoryStorage();
    const journal = makeCancelJournal({ genesisHash: G, venueId: 0, main: main.address, storage });
    const attempt = journal.begin(13, 1000);
    let release!: () => void;
    fakeFetch.mockImplementationOnce(async (input, init) => {
      await new Promise<void>(resolve => { release = resolve; }); return answerFetch(input, init);
    });
    const account = service(storage).account(trader); const stop = new AbortController();
    const pending = account.checkCancelAttempt(attempt.id, stop.signal); const rejected = expect(pending).rejects.toThrow();
    await flush(); stop.abort(new Error("left page")); await rejected;
    release(); await flush(); await flush();
    expect(called("POST", "/auth/challenge")).toHaveLength(1);
    expect(called("POST", "/auth/session")).toHaveLength(0);
    expect(called("GET", "/orders")).toHaveLength(0);
  });
  it("marks a definite missing-order refusal without claiming the trade stopped", async () => {
    const previous = routes["DELETE /orders/13"];
    routes["DELETE /orders/13"] = () => [404, { error: "not waiting", reason: "no_such_order" }];
    try {
      const account = service().account(trader); await expect(account.cancel("13")).rejects.toThrow();
      expect(account.cancelAttempts()[0]).toMatchObject({ state: "refused", reply: null });
    } finally { routes["DELETE /orders/13"] = previous; }
  });
  it.each([
    [409, { reason: "bad_nonce", error: "the withdrawal is refused" }],
    [409, { reason: null, error: "the nonce must be greater than the last one" }],
    [409, { reason: "", error: "the nonce must be greater than the last one" }],
    [409, {}],
    [403, { reason: "scope_expired", error: "that main account has not registered" }],
    [503, { reason: "venue_stopped", error: "the log could not be written" }],
    [502, { reason: "bad_nonce" }],
    [503, { reason: "rate_limited" }],
    [408, { error: "timeout" }],
    [409, { reason: "future_reason" }],
    [403, { reason: "bad_nonce" }],
    [202, { seq: 32, logged: true, rejected: null, outcome: [{ closed: 13, reason: "Cancelled", rejected: "ProxyExpired", seq: 32 }] }],
    [202, { seq: 32, logged: true, rejected: null, outcome: [{ closed: 13, reason: "Cancelled", effect: "unrecognized" }] }],
    [202, { seq: 32, logged: true, rejected: "  ", outcome: [] }],
    [202, { seq: 32, logged: true, rejected: "ProxyExpired", outcome: [
      { seq: 32, rejected: "ProxyExpired" }, { seq: 32, rejected: "ProxyExpired" },
    ] }],
    [202, { seq: 13, logged: true, rejected: "ProxyExpired", outcome: [] }],
    [202, { seq: 32, logged: true, rejected: "ProxyExpired", outcome: [{ seq: 32, rejected: "OrderNotFound" }] }],
    [202, { seq: 32, logged: false, rejected: "ProxyExpired", outcome: [] }],
    [202, { seq: 32, logged: true, rejected: "NotOrderOwner", outcome: [{ closed: 13, reason: "Cancelled" }] }],
    [202, { seq: 32, logged: true, rejected: "ProxyExpired", outcome: [{ seq: 31, rejected: "ProxyExpired" }] }],
  ] as const)("keeps a contradictory single cancel pending after %s %j", async (status, body) => {
    const previous = routes["DELETE /orders/13"];
    routes["DELETE /orders/13"] = () => [status, body];
    const storage = memoryStorage();
    const beforeSign = vi.fn();
    try {
      const error = await service(storage).account(trader).cancel("13", { beforeSign }).catch(e => e);
      expect(beforeSign).toHaveBeenCalledTimes(1);
      const reloaded = service(storage).account(trader);
      expect(reloaded.cancelAttempts()[0].state).toBe("pending");
      expect(describeCancelError(error)).toMatch(/could not be confirmed.*saved stop requests/i);
      await expect(reloaded.cancel("13")).rejects.toMatchObject({ reason: "cancel_pending" });
      expect(called("DELETE", "/orders/13")).toHaveLength(1);
    } finally { routes["DELETE /orders/13"] = previous; }
  });
  it.each([
    [429, { reason: "rate_limited" }, /wait.*check/i],
    [503, { reason: "venue_stopped" }, /exchange.*stopped.*check/i],
    [503, { reason: "awaiting_recovery" }, /paused.*check/i],
    [202, { seq: 32, logged: true, rejected: "ProxyExpired", outcome: [{ seq: 32, rejected: "ProxyExpired" }] }, /time limit.*check/i],
    [202, { seq: 32, logged: true, rejected: "NotOrderOwner", outcome: [] }, /another wallet.*check/i],
  ] as const)("records a definite single cancel refusal after %s %j", async (status, body, remedy) => {
    const previous = routes["DELETE /orders/13"];
    routes["DELETE /orders/13"] = () => [status, body];
    try {
      const account = service().account(trader);
      const error = await account.cancel("13").catch(e => e);
      expect(account.cancelAttempts()[0].state).toBe("refused");
      expect(describeCancelError(error)).toMatch(remedy);
      expect(called("DELETE", "/orders/13")).toHaveLength(1);
    } finally { routes["DELETE /orders/13"] = previous; }
  });
  it("keeps one record across the existing definite stale-nonce retry", async () => {
    const previous = routes["DELETE /orders/13"]; let count = 0;
    routes["DELETE /orders/13"] = call => {
      if (count++) return previous(call);
      state.nonce = 9; return [409, { error: "the nonce must be greater than the last one this account used" }];
    };
    try {
      const account = service().account(trader); await account.cancel("13");
      expect(called("DELETE", "/orders/13").map(c => c.body?.nonce)).toEqual([5, 10]);
      expect(account.cancelAttempts()).toHaveLength(1); expect(account.cancelAttempts()[0].state).toBe("stopped");
    } finally { routes["DELETE /orders/13"] = previous; }
  });
  it("leaves an unknown request intact when checking the wrong wallet's response", async () => {
    const storage = memoryStorage(); const journal = makeCancelJournal({ genesisHash: G, venueId: 0, main: main.address, storage });
    const a = journal.begin(13, 1000); const previous = routes["GET /orders"];
    routes["GET /orders"] = call => { const [status, body] = previous(call); return [status, { ...(body as object), main: proxy.address }]; };
    try { await expect(service(storage).account(trader).checkCancelAttempt(a.id)).rejects.toThrow(); expect(journal.read()[0].state).toBe("pending"); }
    finally { routes["GET /orders"] = previous; }
  });
  it("saves before dispatch and blocks a repeat after a lost reply and reload", async () => {
    const storage = memoryStorage(); const venue = service(storage);
    const previous = routes["DELETE /orders/13"];
    routes["DELETE /orders/13"] = () => {
      expect(venue.account(trader).cancelAttempts()[0]).toMatchObject({ orderId: 13, state: "pending" });
      throw Error("lost reply");
    };
    try {
      await expect(venue.account(trader).cancel("13")).rejects.toThrow();
      const reloaded = service(storage).account(trader);
      expect(reloaded.cancelAttempts()[0]).toMatchObject({ orderId: 13, state: "pending" });
      await expect(reloaded.cancel("13")).rejects.toMatchObject({ reason: "cancel_pending" });
      expect(calls.filter(c => c.method === "DELETE")).toHaveLength(1);
    } finally { routes["DELETE /orders/13"] = previous; }
  });
  it("keeps cancellation uncertain when saved requests become unreadable after dispatch", async () => {
    const storage = memoryStorage();
    const account = service(storage).account(trader);
    const getItem = storage.getItem;
    const error = await account.cancel("13", { beforeSend: () => {
      storage.getItem = () => { throw Error("private storage detail"); };
    } }).catch(reason => reason);
    storage.getItem = getItem;
    expect(error).toMatchObject({ kind: "config", reason: "cancel_storage" });
    expect(called("DELETE", "/orders/13")).toHaveLength(1);
    expect(account.cancelAttempts()[0].state).toBe("pending");
    const message = describeCancelError(error);
    expect(message).toMatch(/could not be confirmed.*waiting.*saved stop requests.*simple/i);
    expect(message).not.toMatch(/private storage detail|did not send|order cancelled/i);
    await expect(account.cancel("13")).rejects.toMatchObject({ reason: "cancel_pending" });
    expect(called("DELETE", "/orders/13")).toHaveLength(1);
  });
  it("never dispatches when durable storage is unavailable", async () => {
    const storage = memoryStorage(); storage.setItem = () => { throw Error("full"); };
    await expect(service(storage).account(trader).cancel("13")).rejects.toMatchObject({ reason: "cancel_storage" });
    expect(calls.filter(c => c.method === "DELETE")).toHaveLength(0);
  });
  it("restores exact receipts and acknowledges them without another cancel", async () => {
    const storage = memoryStorage(); await service(storage).account(trader).cancel("13");
    const reloaded = service(storage).account(trader); const a = reloaded.cancelAttempts()[0];
    expect(a).toMatchObject({ state: "stopped", reply: { seq: 32 } });
    await reloaded.acknowledgeCancelAttempt(a.id);
    expect(reloaded.cancelAttempts()[0].acknowledged).toBe(true);
    expect(calls.filter(c => c.method === "DELETE")).toHaveLength(1);
  });
  it("says after a reload that the trade was no longer waiting, not that the stop was refused", async () => {
    const previous = routes["DELETE /orders/13"]; const storage = memoryStorage();
    const missing = [[404, { error: "not waiting", reason: "no_such_order" }],
      [202, { seq: 32, logged: true, rejected: "OrderNotFound", outcome: [{ seq: 32, rejected: "OrderNotFound" }] }]] as const;
    try {
      for (const [status, body] of missing) {
        routes["DELETE /orders/13"] = () => [status, body];
        await expect(service(storage).account(trader).cancel("13")).rejects.toThrow();
        expect(service(storage).account(trader).cancelAttempts()[0]).toMatchObject({ state: "refused", settled: "missing" });
      }
      routes["DELETE /orders/13"] = () => [429, { reason: "rate_limited" }];
      await expect(service(storage).account(trader).cancel("13")).rejects.toThrow();
      expect(service(storage).account(trader).cancelAttempts()[0].settled).toBeUndefined();
    } finally { routes["DELETE /orders/13"] = previous; }
  });
  describe("settling a stop without a reply", () => {
    const lost = async (storage = memoryStorage()) => {
      const previous = routes["DELETE /orders/13"];
      routes["DELETE /orders/13"] = () => { throw Error("lost reply"); };
      try { await expect(service(storage).account(trader).cancel("13")).rejects.toThrow(); }
      finally { routes["DELETE /orders/13"] = previous; }
      const account = service(storage).account(trader);
      return { account, storage, id: account.cancelAttempts()[0].id };
    };
    it("allows a new stop after a fresh read still lists the trade as waiting", async () => {
      const { account, id } = await lost(); state.orders = [resting(13)]; state.history = [];
      await expect(account.cancel("13")).rejects.toMatchObject({ reason: "cancel_pending" });
      expect(await account.settleCancelAttempt(id)).toMatchObject({ state: "waiting", ended: false });
      expect(account.cancelAttempts()[0]).toMatchObject({ settled: "waiting", acknowledged: true });
      expect(called("DELETE", "/orders/13")).toHaveLength(1);
      await account.cancel("13");
      expect(called("DELETE", "/orders/13")).toHaveLength(2);
    });
    it("closes the request when the complete list no longer has the trade", async () => {
      const { account, id } = await lost(); state.orders = [resting(12)]; state.history = [past(13, "resting")];
      expect(await account.checkCancelAttempt(id)).toMatchObject({ state: "unknown", ended: true });
      expect(account.cancelAttempts()[0].state).toBe("pending");
      await account.settleCancelAttempt(id);
      expect(account.cancelAttempts()[0]).toMatchObject({ settled: "ended", acknowledged: true });
      expect(called("DELETE", "/orders/13")).toHaveLength(1);
    });
    it("keeps the request when the read fails or cannot tell", async () => {
      const { account, id } = await lost(); const previous = routes["GET /orders"];
      try {
        routes["GET /orders"] = () => [500, { error: "down" }];
        await expect(account.settleCancelAttempt(id)).rejects.toThrow();
        state.orders = [resting(12)]; state.history = [];
        routes["GET /orders"] = call => { const [status, body] = previous(call); return [status, { ...(body as object), total_orders: 900 }]; };
        expect(await account.settleCancelAttempt(id)).toMatchObject({ state: "unknown", ended: false });
        expect(account.cancelAttempts()[0].state).toBe("pending");
      } finally { routes["GET /orders"] = previous; }
    });
    it.each(["filled", "closed"] as const)("closes the request of a trade that the history shows as %s, also when the list is longer than the read", async outcome => {
      const { account, id } = await lost(); const previous = routes["GET /orders"];
      state.orders = [resting(12)]; state.history = [past(13, outcome)];
      routes["GET /orders"] = call => { const [status, body] = previous(call); return [status, { ...(body as object), total_orders: 900 }]; };
      try {
        expect(await account.settleCancelAttempt(id)).toMatchObject({ state: outcome, ended: true });
        expect(account.cancelAttempts()[0]).toMatchObject({ settled: "ended", acknowledged: true });
      } finally { routes["GET /orders"] = previous; }
    });
    it("reads on to the page that covers the trade", async () => {
      const { account, id } = await lost(); state.history = [];
      state.orders = [resting(9), resting(10), resting(13)];
      expect(await account.checkCancelAttempt(id)).toMatchObject({ state: "waiting", ended: false });
      state.orders = [resting(9), resting(10), resting(11), resting(14), resting(15)];
      expect(await account.checkCancelAttempt(id)).toMatchObject({ state: "unknown", ended: true });
      expect(calls.filter(c => c.path === "/orders" && c.method === "GET").slice(-2).map(c => c.query.get("offset"))).toEqual([null, "2"]);
    });
    it("does not settle while a stop is under way in another tab", async () => {
      const { storage, id } = await lost(); state.orders = [resting(13)];
      const busy: OrderLock = async () => { throw new VenueError({ kind: "invalid", message: "busy" }); };
      const account = service(storage, busy).account(trader);
      await expect(account.settleCancelAttempt(id)).rejects.toThrow("busy");
      expect(account.cancelAttempts()[0].state).toBe("pending");
    });
  });
  it("reads bounded history after a lost reply without treating closed as cancelled", async () => {
    const previous = routes["DELETE /orders/13"];
    routes["DELETE /orders/13"] = () => { throw Error("lost reply"); };
    try {
      const account = service().account(trader); await expect(account.cancel("13")).rejects.toThrow();
      state.orders = []; state.history = [past(13, "closed")];
      const a = account.cancelAttempts()[0];
      expect(await account.checkCancelAttempt(a.id)).toMatchObject({ state: "closed", seq: 30 });
      expect(account.cancelAttempts()[0].state).toBe("pending");
      expect(calls.filter(c => c.method === "DELETE")).toHaveLength(1);
      expect(calls.filter(c => c.path === "/orders").at(-1)?.query.get("limit")).toBe("500");
    } finally { routes["DELETE /orders/13"] = previous; }
  });
});
const CONFIG: VenueConfig = {
  gatewayUrl: "http://gateway.test",
  wsUrl: "ws://gateway.test",
  rpcUrl: "ws://rpc.test",
  genesisHash: G,
  venueId: 0,
  pallet: "VenueSettlement",
  nativeAssetId: "native",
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
  withdrawalNonce: undefined as number | undefined,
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
    const page = { seq: state.seq, main: state.granted, nonce: state.nonce, withdrawal_nonce: state.withdrawalNonce, total_orders: state.orders.length, offset, limit: 2 };
    return [200, { ...page, orders: state.orders.slice(offset, offset + 2), history: state.history }];
  },
  "GET /balances": () => [200, { seq: 5, main: state.granted, balances: [{ asset: "local:7", free: "100000000", reserved: "1500000" }, { asset: "local:99", free: "1", reserved: "0" }] }],
  "GET /trades": () => [200, { seq: 6, main: state.granted, trades: [fill(19), fill(21)] }],
  "POST /orders": ({ body }) => {
    const type = body!.order_type as { qty: string; type: string; tif?: string };
    const lots = (BigInt(type.qty) / 1000000000n).toString();
    return [202, { seq: 31, logged: true, rejected: null, outcome: [
      { accepted: 31, market: body!.market, side: body!.side, lots },
      type.type === "limit" && type.tif === "gtc" ? { resting: 31, remaining_lots: lots } : { closed: 31, reason: "Remainder" },
    ] }];
  },
  "DELETE /orders/13": () => [202, { seq: 32, logged: true, rejected: null, outcome: [{ closed: 13, reason: "Cancelled" }] }],
  "DELETE /orders": () => [202, { seq: 33, logged: true, rejected: null, outcome: [
    ...[11, 12, 13].map(closed => ({ closed, reason: "Cancelled" })), { bulk_cancelled: 3, market: M }] }],
  "GET /healthz": () => [200, { role: "sequencer", last_ingress_nonce: 40, chain_lag: 0, order_entry_open: true, fatal: false }],
  "POST /withdrawals": () => [202, { seq: 34, logged: true, rejected: null, outcome: [] }],
  "GET /withdrawals/2/0/proof": () => [
    200,
    {
      seq: 41,
      snapshot_id: 2,
      index: 0,
      accepted: true,
      status: "accepted",
      slow_lane_opens_at: 1240,
      withdrawal: leafHex(),
      account: state.granted,
      asset: "native",
      amount: "1000000000",
      proof: [`0x${"11".repeat(32)}`],
    },
  ],
};
// formats.md §1, Withdrawal { index, withdrawal_id { account, nonce }, account, asset, amount }.
const leafHex = () =>
  u8aToHex(
    concat(u32(0), accountBytes(main.address), u64(9), accountBytes(main.address), assetBytes("native"), u128(1_000_000_000n))
  );
const calls: Call[] = [];
let orderBarrier: Promise<void> | null = null;
const answerFetch = async (input: string | URL | Request, init?: RequestInit) => {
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
  if (call.method === "POST" && call.path === "/orders" && orderBarrier) await orderBarrier;
  const [status, body] = (routes[`${call.method} ${call.path}`] ?? (() => [404, { error: "no route" }]))(call);
  return new Response(JSON.stringify(body), { status });
};
const fakeFetch = vi.fn(answerFetch);
const called = (method: string, path: string) => calls.filter((c) => c.method === method && c.path === path);

const fakeChain = (): ChainReader => ({
  tradeSnapshotAnchor: vi.fn(),
  tradeSnapshotPage: vi.fn(),
  assetMeta: vi.fn(async (id: bigint) =>
    id === 7n ? { symbol: "VQ", name: "Venue Quote", decimals: 6 } : id === 8n ? { symbol: "VE", name: "Venue Eight", decimals: 6 } : null
  ),
  ownerOf: vi.fn(async () => null),
  proxiesOf: vi.fn(async () => []),
  registered: vi.fn(async () => true),
  allowlist: vi.fn(async () => [
    { asset: "native", cap: 0n, enabled: true },
    { asset: "local:7", cap: 0n, enabled: true },
  ]),
  holdings: vi.fn(async () => new Map()),
  walletHoldings: vi.fn(async () => ({ total: new Map(), spendable: new Map() })),
  depositLog: vi.fn(async () => [
    { asset: "local:7", ingressNonce: 30n, amount: 5_000_000n },
    { asset: "native", ingressNonce: 41n, amount: 1_000_000_000_000n },
  ]),
  claimRecord: vi.fn(async ({ snapshotId }: { snapshotId: number }) => records[snapshotId]),
  exitRecord: vi.fn(async () => exitAt),
});
// Venue ruling 82: what the chain holds about the forced exit, as src/venue/chain.ts exitRecord reads it.
const exitRecordOf = (o: Partial<ExitRecord> = {}): ExitRecord => ({
  halted: true,
  haltedSince: 50n,
  exitDelay: 5n,
  base: { snapshotId: 7, governance: false, status: "accepted", slowLaneOpensAt: 80n },
  openDisputes: 0,
  now: 58n,
  ...o,
});
let exitAt: ExitRecord = exitRecordOf();
const record = (o: Partial<ClaimRecord> = {}): ClaimRecord => ({
  status: "accepted",
  publicDispute: false,
  slowLaneOpensAt: 1300n,
  claimsClosed: false,
  claimed: false,
  fastLaneRoom: 0n,
  now: 1100n,
  ...o,
});
// Snapshot 2 has room on its fast lane; snapshot 3 does not, and its slow lane opens at 1300.
const records: Record<number, ClaimRecord> = { 2: record({ fastLaneRoom: 10n ** 18n }), 3: record() };
const fakeCalls = (): ChainCalls => ({
  register: vi.fn(),
  addProxy: vi.fn(),
  removeProxy: vi.fn(),
  deposit: vi.fn(),
  claimWithdrawal: vi.fn(async (...args: unknown[]) => ({ claim: args }) as never),
});
let chainCalls: ChainCalls;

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
  closed = false;
  close() {
    this.closed = true;
  }
  send(message: unknown) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
  drop() {
    this.onclose?.({});
  }
}

const memoryStorage = () => {
  const values = new Map<string, string>();
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } } as Storage;
};
const service = (orderStorage = memoryStorage(), orderLock: OrderLock = async (_key, action) => action(), chain = fakeChain()) =>
  createVenueService({
    config: CONFIG,
    fetch: fakeFetch as typeof fetch,
    chain,
    calls: (chainCalls = fakeCalls()),
    transport: (url, token) => new FakeSocket(url, token) as never,
    orderStorage,
    orderLock,
  });
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  // native_local:9 names an asset the chain has no metadata for, and every load says so.
  warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  calls.length = 0;
  orderBarrier = null;
  fakeFetch.mockReset().mockImplementation(answerFetch);
  FakeSocket.made = [];
  state.orders = [resting(13), resting(15), resting(17)];
  state.history = [past(13, "resting", "2"), past(15, "resting"), past(17, "resting"), past(18, "filled", "6")];
  state.nonce = 4;
  state.withdrawalNonce = undefined;
  state.seq = 30;
  state.granted = ss58(main.address);
});
afterEach(() => {
  vi.restoreAllMocks();
});

it("reads both wallet figures for the funding address and the active asset catalogue", async () => {
  const chain = fakeChain();
  const observed = { total: new Map([["native", "29"]]), spendable: new Map([["native", "4"]]) };
  vi.mocked(chain.walletHoldings).mockResolvedValue(observed);
  const venue = service(undefined, undefined, chain);
  const { assets } = await venue.markets();
  expect(await venue.walletHoldings(main.address)).toBe(observed);
  expect(chain.walletHoldings).toHaveBeenCalledWith(main.address, assets);
  expect(chain.holdings).not.toHaveBeenCalled();
});

describe("the catalogue (api.md §8)", () => {
  it("bounds authentication too and never signs a challenge arriving after the deadline", async () => {
    const venue = service(); const m = (await venue.markets()).markets[0];
    const sign = vi.spyOn(proxy, "sign");
    let finish!: (response: Response) => void;
    fakeFetch.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    vi.useFakeTimers();
    try {
      const pending = venue.account(trader).resultBalances(m.id, 5);
      const rejected = expect(pending).rejects.toMatchObject({ reason: "failed" });
      await vi.advanceTimersByTimeAsync(5_000); await rejected;
      finish(new Response(JSON.stringify({ challenge: `0x${"07".repeat(32)}`, chain_genesis_hash: G, venue_id: 0, expires_at_ms: 9e12 })));
      await vi.advanceTimersByTimeAsync(1);
      expect(sign).not.toHaveBeenCalled(); expect(called("POST", "/auth/session")).toHaveLength(0);
      expect(called("GET", "/balances")).toHaveLength(0);
    } finally { vi.useRealTimers(); }
  });
  it("opens a bounded result-read session without placing an order or allocating a nonce", async () => {
    const venue = service(); const m = (await venue.markets()).markets[0];
    expect(await venue.account(trader).resultBalances(m.id, 5)).toMatchObject({ seq: 5 });
    expect(called("POST", "/auth/session")).toHaveLength(1);
    expect(called("GET", "/nonce")).toHaveLength(0); expect(called("POST", "/orders")).toHaveLength(0);
  });
  it.each(["bad_token", "missing_token", "scope_expired"])("limits result-read session renewal for %s", async (reason) => {
    const venue = service(); const m = (await venue.markets()).markets[0];
    await venue.account(trader).balances();
    const original = routes["GET /balances"]; let tries = 0;
    routes["GET /balances"] = (call) => ++tries === 1 ? [401, { error: reason, reason }] : original(call);
    try {
      if (reason === "scope_expired") await expect(venue.account(trader).resultBalances(m.id, 5)).rejects.toMatchObject({ reason: "failed" });
      else expect(await venue.account(trader).resultBalances(m.id, 5)).toMatchObject({ seq: 5 });
      expect(called("POST", "/auth/session")).toHaveLength(reason === "scope_expired" ? 1 : 2);
      expect(called("POST", "/orders")).toHaveLength(0);
    } finally { routes["GET /balances"] = original; }
  });
  it("reads result balances using the trade's session, without another signature or order", async () => {
    const original = routes["GET /balances"];
    routes["GET /balances"] = () => [200, { seq: 31, main: ss58(main.address), balances: [
      { asset: "native", free: "1100000000000", reserved: "300000000000" },
      { asset: "local:7", free: "99000000", reserved: "0" },
    ] }];
    try {
      const venue = service(); const m = (await venue.markets()).markets[0];
      await venue.account(trader).place({ market: m, side: "Bid", type: "LIMIT", price: "1.5", amount: 0.002 });
      const sign = vi.spyOn(proxy, "sign");
      expect(await venue.account(trader).resultBalances(m.id, 31)).toMatchObject({ seq: 31, rows: [
        { assetId: "native", free: "1.1", reserved: "0.3" }, { assetId: "local:7", free: "99", reserved: "0" },
      ] });
      expect(sign).not.toHaveBeenCalled(); expect(called("POST", "/orders")).toHaveLength(1);
      expect(called("POST", "/auth/session")).toHaveLength(1);
    } finally { routes["GET /balances"] = original; }
  });
  it("lists the enabled markets with each asset's symbol and decimals from the chain, once", async () => {
    const venue = service();
    const { markets, assets, lookup } = await venue.markets();
    // native_local:8 is disabled; native_local:9's quote has no metadata on chain.
    expect(markets.map((m) => [m.id, m.name])).toEqual([["native-local:7", "Unit/VQ"]]);
    expect(assets.map((a) => [a.id, a.ticker, a.decimal])).toEqual([["native", "Unit", 12], ["local:7", "VQ", 6], ["local:8", "VE", 6]]);
    expect(lookup.get("native-local:8")?.terms.enabled).toBe(false);
    expect(warn).toHaveBeenCalledWith("[venue] local:9 has no metadata on chain, so it and its markets are left out");
    await venue.markets();
    expect(called("GET", "/markets")).toHaveLength(1);
  });

  it("expires stalled market reads, shares each attempt and ignores late results after recovery", async () => {
    const chain = fakeChain();
    const venue = service(undefined, undefined, chain);
    const sign = vi.spyOn(proxy, "sign");
    const late: ((response: Response) => void)[] = [];
    const stalled = () => new Promise<Response>(resolve => { late.push(resolve); });
    fakeFetch.mockImplementationOnce(stalled).mockImplementationOnce(stalled);
    vi.useFakeTimers();
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        const result = venue.markets();
        expect(venue.markets()).toBe(result);
        const failed = vi.fn();
        void result.catch(failed);
        await vi.advanceTimersByTimeAsync(14_999);
        expect(failed).not.toHaveBeenCalled();
        expect(fakeFetch).toHaveBeenCalledTimes(attempt + 1);
        await vi.advanceTimersByTimeAsync(1);
        expect(failed).toHaveBeenCalledWith(expect.objectContaining({ kind: "network", endpoint: "GET /v1/markets" }));
        expect(fakeFetch.mock.calls[attempt][1]?.signal?.aborted).toBe(true);
        expect(vi.getTimerCount()).toBe(0);
      }

      const recovered = await venue.markets();
      expect(recovered.markets.map(m => m.name)).toEqual(["Unit/VQ"]);
      for (const finish of late.reverse()) finish(new Response(JSON.stringify({ seq: 1, markets: [] })));
      await vi.advanceTimersByTimeAsync(1);
      expect(await venue.markets()).toBe(recovered);
      expect(chain.assetMeta).toHaveBeenCalledTimes(3);
      expect(fakeFetch.mock.calls.map(([, init]) => init?.method)).toEqual(["GET", "GET", "GET"]);
      expect(sign).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });

  it.each(["allowlist", "assetMeta"] as const)("bounds a pending %s in the same market read and releases the next caller", async stage => {
    const chain = fakeChain();
    let resume!: () => void;
    const held = new Promise<void>(resolve => { resume = resolve; });
    if (stage === "allowlist") vi.mocked(chain.allowlist).mockImplementationOnce(async () => { await held; return []; });
    else vi.mocked(chain.assetMeta).mockImplementationOnce(async () => { await held; return null; });
    const venue = service(undefined, undefined, chain);
    vi.useFakeTimers();
    try {
      const failed = vi.fn();
      void venue.markets().catch(failed);
      await vi.advanceTimersByTimeAsync(15_000);
      expect(failed).toHaveBeenCalledOnce();
      expect(vi.getTimerCount()).toBe(0);
      const next = await venue.markets();
      expect(next.markets.map(m => m.name)).toEqual(["Unit/VQ"]);
      const quote = venue.loadedAsset("local:7");
      expect(quote?.ticker).toBe("VQ");
      vi.mocked(chain.assetMeta).mockClear();
      warn.mockClear();
      resume();
      await vi.advanceTimersByTimeAsync(1);
      expect(await venue.markets()).toBe(next);
      expect(venue.loadedAsset("local:7")).toBe(quote);
      expect(chain.assetMeta).not.toHaveBeenCalled();
      expect(warn).not.toHaveBeenCalled();
      expect(called("GET", "/markets")).toHaveLength(2);
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });

  it("cancels the pending public request immediately when the chain read fails first", async () => {
    const chain = fakeChain();
    const failure = new VenueError({ kind: "config", message: "Wrong chain" });
    vi.mocked(chain.allowlist).mockRejectedValueOnce(failure);
    fakeFetch.mockImplementationOnce(() => new Promise<Response>(() => {}));
    const venue = service(undefined, undefined, chain);
    vi.useFakeTimers();
    try {
      await expect(venue.markets()).rejects.toBe(failure);
      expect(fakeFetch.mock.calls[0][1]?.signal?.aborted).toBe(true);
      expect(vi.getTimerCount()).toBe(0);
      expect((await venue.markets()).markets.map(m => m.name)).toEqual(["Unit/VQ"]);
      expect(fakeFetch).toHaveBeenCalledTimes(2);
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });

  it("keeps a slow successful market read and cancels its deadline", async () => {
    const venue = service();
    let resume!: () => void;
    const held = new Promise<void>(resolve => { resume = resolve; });
    fakeFetch.mockImplementationOnce(async (...args) => { await held; return answerFetch(...args); });
    vi.useFakeTimers();
    try {
      const pending = venue.markets();
      const signal = fakeFetch.mock.calls[0][1]?.signal;
      expect(signal?.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(14_000);
      resume();
      const ready = await pending;
      expect(ready.markets.map(m => m.name)).toEqual(["Unit/VQ"]);
      expect(vi.getTimerCount()).toBe(0);
      await vi.advanceTimersByTimeAsync(15_000);
      expect(signal?.aborted).toBe(false);
      expect(await venue.markets()).toBe(ready);
      expect(fakeFetch).toHaveBeenCalledOnce();
    } finally { vi.useRealTimers(); }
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
  it("reports missing price terms without instructing the reader to change markets", async () => {
    const venue = service();
    const unavailable = { kind: "invalid", message: expect.stringMatching(/market details/i) };
    await expect.soft(venue.recentPrices("native-local:7")).rejects.toMatchObject(unavailable);
    expect(calls).toHaveLength(0);
    await venue.markets();
    await expect.soft(venue.recentPrices("native-local:99")).rejects.toMatchObject(unavailable);
    expect(calls.some(call => call.path.endsWith("/trades"))).toBe(false);
  });
  it("reads chart prices with trusted market terms and no account session", async () => {
    const venue = service();
    await expect(venue.recentPrices("native-local:7")).rejects.toMatchObject({ kind: "invalid" });
    expect(calls).toHaveLength(0);
    await venue.markets();
    const original = routes["GET /markets/native_local:7/trades"];
    routes["GET /markets/native_local:7/trades"] = () => [200, { seq: 26, market: M, trades: [fill(19), fill(21)] }];
    try {
      const prices = await venue.recentPrices("native-local:7");
      expect(prices.points.map((p) => p.price)).toEqual(["1.5", "1.5"]);
      expect(called("GET", "/markets/native_local:7/trades")[0]).toMatchObject({ auth: null });
      expect(called("GET", "/markets/native_local:7/trades")[0].query.get("limit")).toBe("500");
      expect(called("POST", "/auth/session")).toHaveLength(0);
      await expect(venue.recentPrices("native-local:99")).rejects.toMatchObject({ kind: "invalid" });
    } finally { routes["GET /markets/native_local:7/trades"] = original; }
  });
  it("shows the book, the newest trade first and the last price in whole tokens", async () => {
    const venue = service();
    // 5 lots of 0.001 Unit at 900 quote units a lot.
    expect(await venue.book("native-local:7")).toEqual({ bids: [["0.9", "0.005"]], asks: [["1.5", "0.001"]] });
    expect(called("GET", "/markets/native_local:7/book")[0].query.get("depth")).toBe("20");
    const trades = await venue.recentTrades("native-local:7", 30);
    expect(trades.map((t) => t.timestamp.getTime())).toEqual([1_759_159_000_021, 1_759_159_000_019]);
    expect(trades[0]).toMatchObject({ price: 1.5, qty: 0.002, priceText: "1.5", qtyText: "0.002" });
    expect(await venue.ticker("native-local:7")).toMatchObject({ market: "native-local:7", close: 1.5, open: null });
  });

  it("also rejects a misdirected 20-level read before it can supply an estimate", async () => {
    const venue = service();
    await venue.markets();
    fakeFetch.mockResolvedValueOnce(new Response(JSON.stringify({
      market: "local:1_local:7", seq: 2, asks: [{ price: "1500", lots: "1" }], bids: [],
    })));
    await expect(venue.book("native-local:7")).rejects.toMatchObject({ kind: "malformed" });
  });

  it.each([false, true])("rejects a grouped snapshot for a different market, including empty replies (empty %s)", async empty => {
    const venue = service();
    await venue.markets();
    const snapshot = { market: "local:1_local:7", seq: 2, asks: [], bids: empty ? [] : [{ price: "900", lots: "5" }] };
    fakeFetch.mockResolvedValueOnce(new Response(JSON.stringify(snapshot)));
    await expect(venue.book("native-local:7", 200)).rejects.toMatchObject({ kind: "malformed" });
    fakeFetch.mockResolvedValueOnce(new Response(JSON.stringify({ ...snapshot, market: M })));
    expect((await venue.book("native-local:7", 200)).bids).toEqual(empty ? [] : [["0.9", "0.005"]]);
  });

  it("bounds a stalled Simple book and ignores a late reply after a successful retry", async () => {
    const venue = service();
    await venue.markets();
    let resume!: (response: Response) => void;
    fakeFetch.mockClear().mockImplementationOnce(() => new Promise<Response>(resolve => { resume = resolve; }));
    vi.useFakeTimers();
    try {
      const failed = vi.fn(), received = vi.fn();
      void venue.book("native-local:7").then(received, failed);
      await vi.advanceTimersByTimeAsync(14_999);
      expect(failed).not.toHaveBeenCalled();
      expect(fakeFetch).toHaveBeenCalledOnce();
      await vi.advanceTimersByTimeAsync(1);
      expect(failed).toHaveBeenCalledWith(expect.objectContaining({ kind: "network" }));
      expect(fakeFetch.mock.calls[0][1]?.signal?.aborted).toBe(true);
      expect((await venue.book("native-local:7")).asks).toEqual([["1.5", "0.001"]]);
      resume(new Response(JSON.stringify({ seq: 1, market: M, depth: 20, bids: [], asks: [] })));
      await vi.advanceTimersByTimeAsync(1);
      expect(received).not.toHaveBeenCalled();
      expect(failed).toHaveBeenCalledOnce();
      expect(fakeFetch).toHaveBeenCalledTimes(2);
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });

  it("bounds repeated stalled display books and accepts a slow recovery without asking for a signature", async () => {
    const venue = service();
    await venue.markets();
    const sign = vi.spyOn(proxy, "sign");
    const late: ((response: Response) => void)[] = [];
    const held = () => new Promise<Response>(resolve => { late.push(resolve); });
    fakeFetch.mockClear().mockImplementationOnce(held).mockImplementationOnce(held);
    vi.useFakeTimers();
    try {
      for (const i of [0, 1]) {
        const failed = vi.fn();
        void venue.book("native-local:7", 200).catch(failed);
        await vi.advanceTimersByTimeAsync(14_999);
        expect(failed).not.toHaveBeenCalled();
        expect(fakeFetch).toHaveBeenCalledTimes(i + 1);
        await vi.advanceTimersByTimeAsync(1);
        expect(failed).toHaveBeenCalledWith(expect.objectContaining({ kind: "network" }));
        expect(fakeFetch.mock.calls[i][1]?.signal?.aborted).toBe(true);
        expect(vi.getTimerCount()).toBe(0);
      }
      let finish!: () => void;
      const slow = new Promise<void>(resolve => { finish = resolve; });
      fakeFetch.mockImplementationOnce(async (...args) => { await slow; return answerFetch(...args); });
      const ready = venue.book("native-local:7", 200);
      await vi.advanceTimersByTimeAsync(14_000);
      finish();
      expect((await ready).bids).toEqual([["0.9", "0.005"]]);
      expect(vi.getTimerCount()).toBe(0);
      for (const resume of late.reverse()) resume(new Response("late invalid reply"));
      await vi.advanceTimersByTimeAsync(20_000);
      expect(fakeFetch.mock.calls[2][1]?.signal?.aborted).toBe(false);
      expect(fakeFetch.mock.calls.map(([, init]) => init?.method)).toEqual(["GET", "GET", "GET"]);
      expect(sign).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });

  it("abandons a grouped read when the view changes even if the gateway ignores cancellation", async () => {
    const venue = service();
    await venue.markets();
    const read: (market: string, depth: 200, signal: AbortSignal) => Promise<unknown> = venue.book;
    const stop = new AbortController();
    fakeFetch.mockClear().mockImplementationOnce(() => new Promise<Response>(() => {}));
    vi.useFakeTimers();
    try {
      const failed = vi.fn();
      void read("native-local:7", 200, stop.signal).catch(failed);
      await vi.advanceTimersByTimeAsync(1);
      expect(fakeFetch).toHaveBeenCalledOnce();
      stop.abort(new Error("left grouped view"));
      await vi.advanceTimersByTimeAsync(1);
      expect(failed).toHaveBeenCalledWith(stop.signal.reason);
      expect(fakeFetch.mock.calls[0][1]?.signal?.aborted).toBe(true);
      expect(vi.getTimerCount()).toBe(0);
      await expect(read("native-local:7", 200, stop.signal)).rejects.toBe(stop.signal.reason);
      expect(fakeFetch).toHaveBeenCalledOnce();
      expect((await venue.book("native-local:7")).asks).toEqual([["1.5", "0.001"]]);
      expect(called("GET", "/markets/native_local:7/book").at(-1)?.query.get("depth")).toBe("20");
    } finally { vi.useRealTimers(); }
  });

  it("does not start the deep request if cancelled while waiting for the shared catalogue", async () => {
    const venue = service();
    const read: (market: string, depth: 200, signal: AbortSignal) => Promise<unknown> = venue.book;
    const stop = new AbortController();
    let release!: () => void;
    const waiting = new Promise<void>(resolve => { release = resolve; });
    fakeFetch.mockImplementationOnce(async (...args) => { await waiting; return answerFetch(...args); });
    const failed = vi.fn();
    void read("native-local:7", 200, stop.signal).catch(failed);
    const catalogue = venue.markets();
    stop.abort(new Error("selected another market"));
    release();
    expect((await catalogue).markets.map(m => m.name)).toEqual(["Unit/VQ"]);
    await flush();
    expect(failed).toHaveBeenCalledWith(stop.signal.reason);
    expect(called("GET", "/markets/native_local:7/book")).toHaveLength(0);
    expect(called("GET", "/markets")).toHaveLength(1);
  });

  it("requests 200 levels for the grouped display and keeps the stream depth separate", async () => {
    const venue = service();
    await venue.book("native-local:7", 200);
    expect(called("GET", "/markets/native_local:7/book")[0].query.get("depth")).toBe("200");
  });
  it("refuses a market the venue does not list", async () => {
    await expect(service().book("native-local:99")).rejects.toMatchObject({ kind: "invalid" });
  });
});

describe("account reads (api.md §4, §9)", () => {
  it("reads waiting trades from state with a bounded session and no trade writes or fill history", async () => {
    const venue = service(); const market = (await venue.markets()).markets[0];
    const result = await venue.account(trader).waitingTrades(market.id);
    expect(result).toMatchObject({ complete: true, seq: 30, rows: [
      { id: 17, price: "1", remaining: "0.004", held: "0.004" },
      { id: 15, price: "1", remaining: "0.004", held: "0.004" },
      { id: 13, price: "1", remaining: "0.004", held: "0.004" },
    ] });
    expect(called("GET", "/orders").map(c => c.query.get("offset"))).toEqual(["0", "2"]);
    expect(called("POST", "/auth/session")).toHaveLength(1);
    expect(called("GET", "/trades")).toHaveLength(0);
    expect(calls.filter(c => c.method !== "GET").map(c => c.path)).toEqual(["/auth/challenge", "/auth/session"]);
    const requests = fakeFetch.mock.calls.filter(c => String(c[0]).includes("/v1/orders"));
    expect(requests.every(c => c[1]?.cache === "no-store" && c[1]?.signal instanceof AbortSignal)).toBe(true);
  });
  it("uses an existing read token without signing and renews a refused token once", async () => {
    const venue = service(); const market = (await venue.markets()).markets[0]; await venue.account(trader).orders();
    const sign = vi.spyOn(proxy, "sign");
    await venue.account(trader).waitingTrades(market.id); expect(sign).not.toHaveBeenCalled();
    const original = routes["GET /orders"]; let refusals = 0;
    routes["GET /orders"] = c => ++refusals === 1 ? [401, { error: "invalid token", reason: "bad_token" }] : original(c);
    try {
      expect((await venue.account(trader).waitingTrades(market.id)).complete).toBe(true);
      expect(sign).toHaveBeenCalledTimes(1); expect(called("POST", "/auth/session")).toHaveLength(2);
    } finally { routes["GET /orders"] = original; }
  });
  it("does not sign a read challenge that arrives after its deadline", async () => {
    const venue = service(); const market = (await venue.markets()).markets[0]; const sign = vi.spyOn(proxy, "sign");
    let finish!: (reply: Response) => void;
    fakeFetch.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    vi.useFakeTimers();
    try {
      const request = venue.account(trader).waitingTrades(market.id);
      const rejected = expect(request).rejects.toMatchObject({ reason: "failed" });
      await vi.advanceTimersByTimeAsync(10_000); await rejected;
      finish(new Response(JSON.stringify({ challenge: `0x${"07".repeat(32)}`, expires_at_ms: 9e12, chain_genesis_hash: G, venue_id: 0 })));
      await vi.advanceTimersByTimeAsync(1);
      expect(sign).not.toHaveBeenCalled(); expect(called("GET", "/orders")).toHaveLength(0);
      expect(called("POST", "/auth/session")).toHaveLength(0);
    } finally { vi.useRealTimers(); }
  });
  it("rejects a session for another wallet before reading its private orders", async () => {
    const venue = service(); const market = (await venue.markets()).markets[0];
    state.granted = ss58(proxy.address);
    await expect(venue.account(trader).waitingTrades(market.id)).rejects.toMatchObject({ reason: "failed" });
    expect(called("GET", "/orders")).toHaveLength(0);
  });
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

  it.each(["wallet", "duplicate", "free", "reserved"])("refuses a balance snapshot with an invalid %s", async problem => {
    const row = { asset: "local:7", free: "2", reserved: "1" };
    const rows = problem === "duplicate" ? [row, row] : [{ ...row,
      ...(problem === "free" || problem === "reserved" ? { [problem]: (1n << 128n).toString() } : {}) }];
    const original = routes["GET /balances"];
    routes["GET /balances"] = () => [200, { seq: 9, main: problem === "wallet" ? ss58(proxy.address) : state.granted, balances: rows }];
    try {
      await expect(service().account(trader).balances()).rejects.toMatchObject({
        kind: problem === "free" || problem === "reserved" ? "malformed" : "unavailable",
      });
    } finally { routes["GET /balances"] = original; }
  });

  it("keeps foreign and closed stream snapshots out of the current wallet balance cache", async () => {
    const venue = service();
    await venue.markets();
    const publish = vi.fn(), failed = vi.fn();
    const stream = venue.watch.balances(trader, publish, failed);
    await vi.waitFor(() => expect(FakeSocket.made).toHaveLength(1));
    const snapshot = { stream: "balances", seq: 5, main: state.granted, balances: [{ asset: "local:7", free: "7000000", reserved: "0" }] };
    FakeSocket.made[0].send({ ...snapshot, main: ss58(proxy.address) });
    expect(publish).not.toHaveBeenCalled();
    expect(failed).toHaveBeenCalledTimes(1);
    FakeSocket.made[0].send({ ...snapshot, seq: 6 });
    expect(publish).toHaveBeenCalledTimes(1);
    expect(publish.mock.calls[0][0][0].freeText).toBe("7");
    stream.close();
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it("does not republish a cached balance during a reported stream gap", async () => {
    const venue = service();
    await venue.markets();
    const publish = vi.fn();
    const stream = venue.watch.balances(trader, publish);
    await vi.waitFor(() => expect(FakeSocket.made).toHaveLength(1));
    FakeSocket.made[0].send({ stream: "balances", seq: 5, main: state.granted, balances: [] });
    expect(publish).toHaveBeenCalledTimes(1);
    FakeSocket.made[0].send({ stream: "balances", lagged: 1 });
    expect(publish).toHaveBeenCalledTimes(1);
    stream.close();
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

  it("reauthenticates after changing the RPC and keeps pending writes on the same venue",async()=>{
    const tab=storage(), ledger=memoryStorage();
    vi.stubGlobal("sessionStorage",tab);
    const journal=makeCancelJournal({genesisHash:G,venueId:0,main:main.address,storage:ledger});
    try {
      await service().account(trader).balances();
      const attempt=journal.begin(13,1000);
      const next=createVenueService({config:{...CONFIG,rpcUrl:"wss://alternate.invalid"}, freshSession:true,
        fetch:fakeFetch as typeof fetch,chain:fakeChain(),calls:fakeCalls(),orderStorage:ledger,
        orderLock:async (_key,action)=>action()});
      const account=next.account(trader);
      expect(account.cancelAttempts()[0].id).toBe(attempt.id);
      await account.balances();
      expect(called("POST","/auth/challenge")).toHaveLength(2);
      await expect(account.cancel("13")).rejects.toThrow();
      expect(called("DELETE","/orders/13")).toHaveLength(0);
      expect(journal.read()[0].id).toBe(attempt.id);
    } finally {vi.unstubAllGlobals();}
  });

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

  it.each(["place", "cancel", "cancelAll", "withdraw"] as const)("refuses %s before signing when a warm gateway switches venue", async operation => {
    const venue = service();
    const account = venue.account(trader);
    const market = (await venue.markets()).markets[0];
    await account.balances();
    const sign = vi.spyOn(proxy, "sign");
    const mainSign = vi.spyOn(main, "sign");
    const original = routes["POST /auth/challenge"];
    routes["POST /auth/challenge"] = () => [200, {challenge: '0x' + '07'.repeat(32), expires_at_ms: 9e12, chain_genesis_hash: G, venue_id: 9}];
    try {
      const actions = {
        place: () => account.place({market, side: "Bid", type: "LIMIT", price: "1.5", amount: 0.002}),
        cancel: () => account.cancel("13"),
        cancelAll: () => account.cancelAll(),
        withdraw: () => account.withdraw({asset: "local:7", amount: "1"}, keyFromPair(main)),
      };
      await expect(actions[operation]()).rejects.toMatchObject({kind: "config"});
      expect(sign).not.toHaveBeenCalled();
      expect(mainSign).not.toHaveBeenCalled();
    } finally { routes["POST /auth/challenge"] = original; sign.mockRestore(); mainSign.mockRestore(); }
  });

  it("asks for a withdrawal with the trading key locked, reading the nonce through the stored session", async () => {
    const tab = storage();
    vi.stubGlobal("sessionStorage", tab);
    try {
      await service().account(trader).balances();
      // A reloaded page, its trading key saved with a password and locked: the wallet signs.
      const sealed = keyring.addFromJson(proxy.toJson("secret"));
      const signer = {
        signRaw: vi.fn(async ({ data }: { data: string }) => ({ id: 1, signature: u8aToHex(main.sign(u8aWrapBytes(hexToU8a(data)))) })),
      };
      await service()
        .account({ ...trader, pair: () => sealed })
        .withdraw({ asset: "local:7", amount: "1" }, walletKey(main.address, signer as never));
      expect(sealed.isLocked).toBe(true);
      expect(called("POST", "/auth/challenge")).toHaveLength(2);
      expect(called("POST", "/withdrawals")[0].body).toMatchObject({ amount: "1000000", nonce: 5 });
      expect(signer.signRaw).toHaveBeenCalledOnce();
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

  it.each([
    [502, { reason: "bad_nonce", error: "private" }],
    [403, { reason: "bad_nonce", error: "private" }],
    [408, { error: "timeout" }],
    [409, {}],
    [409, { reason: null, error: "the nonce must be greater than the last one" }],
    [409, { reason: "bad_nonce", error: "the withdrawal is refused" }],
    [409, { reason: "future_reason", error: "the nonce must be greater" }],
    [202, { seq: 31, logged: true, rejected: null, outcome: [
      { accepted: 31, market: M, side: "buy", lots: "2" }, { resting: 31, remaining_lots: "2" },
      { withdrawal_recorded: { index: 3, asset: "local:7", amount: "100" } },
    ] }],
    [202, { seq: 31, logged: true, rejected: null, outcome: [
      { accepted: 31, market: M, side: "buy", lots: "2" }, { resting: 31, remaining_lots: "2" },
      { bulk_cancelled: 1, market: null },
    ] }],
    [409, { reason: "future_reason" }],
    [503, { reason: "rate_limited" }],
    [202, { seq: 31, logged: true, rejected: "ProxyExpired", outcome: [{ rejected: "ProxyExpired", seq: 30 }] }],
    [202, { seq: 31, logged: true, rejected: "ProxyExpired", outcome: [{ rejected: "InsufficientFunds", seq: 31 }] }],
    [202, { seq: 31, logged: true, rejected: "InsufficientFunds", outcome: [{ closed: 31, reason: "Cancelled" }] }],
    [202, { seq: 31, logged: true, rejected: "   ", outcome: [] }],
    [202, { seq: 31, logged: true, rejected: null, outcome: [
      { accepted: 31, market: M, side: "buy", lots: "2" }, { resting: 31, remaining_lots: "2" },
      { rejected: "ProxyExpired", seq: 31 },
    ] }],
  ] as const)("keeps an ambiguous order pending without another submission for %s %j", async (status, response) => {
    const storage = memoryStorage();
    const venue = service(storage);
    const m = (await venue.markets()).markets[0];
    const route = routes["POST /orders"];
    routes["POST /orders"] = () => [status, response];
    try {
      const order = { market: m, side: "Bid", type: "LIMIT", price: "1.5", amount: 0.002 } as const;
      const error = await venue.account(trader).place(order).catch(e => e);
      const sent = called("POST", "/orders");
      expect(sent).toHaveLength(1);
      const reopened = service(storage).account(trader);
      expect(reopened.orderAttempt()).toMatchObject({ state: "pending", body: sent[0].body });
      expect(orderFailureText(error)).toBe(SIMPLE_TRADE.unknownResult);
      expect(plainReason(failureOf(error))).toBe(SIMPLE_TRADE.unknownResult);
      await expect(reopened.place(order)).rejects.toMatchObject({ reason: "order_pending" });
      expect(called("POST", "/orders")).toHaveLength(1);
    } finally { routes["POST /orders"] = route; }
  });

  it.each([
    [403, "scope_expired"], [429, "rate_limited"], [429, "too_many_open_orders"],
    [503, "order_entry_closed"], [503, "venue_stopped"], [503, "entry_budget_reached"], [503, "awaiting_recovery"],
  ] as const)("preserves the confirmed order refusal %s %s", async (status, reason) => {
    const venue = service(memoryStorage());
    const m = (await venue.markets()).markets[0];
    const route = routes["POST /orders"];
    routes["POST /orders"] = () => [status, { reason, error: "private" }];
    try {
      const account = venue.account(trader);
      const error = await account.trade({ market: m, side: "Bid", type: "MARKET", price: "0", amount: 0.002 }).catch(e => e);
      expect(account.orderAttempt()).toMatchObject({ state: "refused", refusal: { status, reason } });
      expect(orderFailureText(error)).not.toBe(SIMPLE_TRADE.unknownResult);
      expect(plainReason(failureOf(error))).not.toContain("private");
      expect(called("POST", "/orders")).toHaveLength(1);
    } finally { routes["POST /orders"] = route; }
  });

  it("keeps a lost response across service restart and checks history without sending again", async () => {
    const storage = memoryStorage();
    const venue = service(storage);
    const m = (await venue.markets()).markets[0];
    const route = routes["POST /orders"];
    let body: Record<string, unknown> | undefined;
    try {
      routes["POST /orders"] = (call) => {
        body = call.body;
        // This is the invariant: recovery data exists BEFORE the request reaches the node.
        expect(venue.account(trader).orderAttempt()).toMatchObject({ state: "pending", body });
        throw new Error("response lost after application");
      };
      await expect(venue.account(trader).place({ market: m, side: "Bid", type: "LIMIT", price: "1.5", amount: 0.002, tif: "ioc" }))
        .rejects.toMatchObject({ kind: "network" });
      expect(called("POST", "/orders")).toHaveLength(1);
      const reopened = service(storage).account(trader);
      expect(reopened.orderAttempt()?.body).toEqual(body);
      await expect(reopened.place({ market: m, side: "Ask", type: "MARKET", price: "0", amount: 0.001 }))
        .rejects.toMatchObject({ reason: "order_pending" });
      // A higher nonce and an absent bounded-history row prove nothing about this request.
      state.nonce = 99;
      state.history = [];
      expect((await reopened.checkOrderAttempt(String(body?.client_id))).state).toBe("pending");
      state.history = [{ ...past(31, "closed", "1"), side: "buy", price: "1500", qty: "2000000000", tif: "ioc", client_id: String(body?.client_id) }];
      state.seq = 31;
      expect(await reopened.checkOrderAttempt(String(body?.client_id))).toMatchObject({ state: "matched", match: { order_id: 31, filled_lots: "1" } });
      expect(called("POST", "/orders")).toHaveLength(1);
    } finally { routes["POST /orders"] = route; }
  });

  it.each([
    ["resting IOC", "resting", "0"],
    ["filled without any lots", "filled", "0"],
    ["short fill", "filled", "1"],
    ["overfill", "filled", "3"],
    ["closed with all lots", "closed", "2"],
    ["closed with excess lots", "closed", "3"],
    ["refusal with a fill", "rejected", "1"],
    ["zero order ID", "closed", "1"],
    ["conflicting order ID", "closed", "1"],
    ["also on the book", "closed", "1"],
    ["another active order with this reference", "closed", "1"],
  ] as const)("keeps a lost Simple order pending after checking history with %s", async (label, outcome, lots) => {
    const storage = memoryStorage();
    const venue = service(storage);
    const market = (await venue.markets()).markets[0];
    const order = { market, side: "Bid", type: "LIMIT", price: "1.5", amount: 0.002, tif: "ioc" } as const;
    const route = routes["POST /orders"];
    try {
      routes["POST /orders"] = () => { throw new Error("response lost"); };
      await expect(venue.account(trader).trade(order)).rejects.toMatchObject({ kind: "network" });
      const reopened = service(storage).account(trader);
      const id = reopened.orderAttempt()!.body.client_id;
      const row: HistoryOrder = { ...past(label === "zero order ID" ? 0 : 31, outcome, lots),
        side: "buy", price: "1500", qty: "2000000000", tif: "ioc", client_id: id };
      if (label === "also on the book") state.orders = [resting(31)];
      if (label === "another active order with this reference") state.orders = [{ ...resting(30), client_id: id }];
      state.history = label === "conflicting order ID" ? [row, past(31, "rejected")] : [row];
      state.seq = 32;
      expect(await reopened.checkOrderAttempt(id)).toMatchObject({ state: "pending", acknowledged: false });
      const afterCheck = service(storage).account(trader);
      expect(afterCheck.orderAttempt()?.state).toBe("pending");
      await expect(afterCheck.place(order)).rejects.toMatchObject({ reason: "order_pending" });
      expect(called("POST", "/orders")).toHaveLength(1);
    } finally { routes["POST /orders"] = route; }
  });

  it("uses the signed order's original lot size for recovery even when markets are offline", async () => {
    const storage = memoryStorage();
    const venue = service(storage);
    const market = (await venue.markets()).markets[0];
    const submit = routes["POST /orders"];
    const list = routes["GET /markets"];
    try {
      routes["POST /orders"] = () => { throw new Error("response lost"); };
      await expect(venue.account(trader).place({ market, side: "Bid", type: "LIMIT", price: "1.5", amount: 0.002, tif: "gtc" }))
        .rejects.toMatchObject({ kind: "network" });
      routes["GET /markets"] = () => [503, {}];
      const reopened = service(storage).account(trader);
      const id = reopened.orderAttempt()!.body.client_id;
      const row: HistoryOrder = { ...past(31, "resting", "2"), side: "buy", price: "1500", qty: "2000000000", client_id: id };
      state.history = [row];
      state.seq = 32;
      expect((await reopened.checkOrderAttempt(id)).state).toBe("pending");
      state.history = [{ ...row, filled_lots: "1" }];
      const active = { ...resting(31, "1"), side: row.side, price: "1500", client_id: id };
      for (const bad of [
        { ...active, remaining_lots: "2" }, { ...active, remaining_lots: "0" },
        { ...active, market: "native_local:8" }, { ...active, price: "1499" },
        { ...active, side: "sell" as const }, { ...active, client_id: past(31, "closed").client_id },
      ]) {
        state.orders = [bad];
        expect((await reopened.checkOrderAttempt(id)).state).toBe("pending");
      }
      state.orders = [active, active];
      expect((await reopened.checkOrderAttempt(id)).state).toBe("pending");
      state.orders = [active];
      expect((await reopened.checkOrderAttempt(id)).state).toBe("matched");
      expect(service(storage).account(trader).orderAttempt()?.match).toEqual(state.history[0]);
      expect(called("POST", "/orders")).toHaveLength(1);
    } finally {
      routes["POST /orders"] = submit;
      routes["GET /markets"] = list;
    }
  });

  it("does not send an order when its exact request cannot be saved", async () => {
    const storage = { ...memoryStorage(), setItem: () => { throw new Error("full"); } };
    const venue = service(storage);
    const m = (await venue.markets()).markets[0];
    await expect(venue.account(trader).place({ market: m, side: "Bid", type: "LIMIT", price: "1.5", amount: 0.002 }))
      .rejects.toMatchObject({ reason: "order_storage" });
    expect(called("POST", "/orders")).toHaveLength(0);
  });

  it("keeps an accepted request unresolved if its receipt cannot be saved", async () => {
    const memory = memoryStorage();
    let writes = 0;
    const storage = { ...memory, setItem: (key: string, value: string) => {
      if (writes++ > 0) throw new Error("storage became full");
      memory.setItem(key, value);
    } };
    const venue = service(storage);
    const m = (await venue.markets()).markets[0];
    await expect(venue.account(trader).place({ market: m, side: "Bid", type: "LIMIT", price: "1.5", amount: 0.002 }))
      .rejects.toMatchObject({ kind: "network", reason: "order_storage" });
    expect(service(memory).account(trader).orderAttempt()?.state).toBe("pending");
    expect(called("POST", "/orders")).toHaveLength(1);
  });

  it("does not report an unknown 202 outcome as a placed order", async () => {
    const venue = service();
    const m = (await venue.markets()).markets[0];
    const route = routes["POST /orders"];
    try {
      routes["POST /orders"] = () => [202, { seq: 31, logged: true, rejected: null, outcome: [{ effect: "new protocol effect" }] }];
      await expect(venue.account(trader).place({ market: m, side: "Bid", type: "LIMIT", price: "1.5", amount: 0.002 }))
        .rejects.toMatchObject({ kind: "network", reason: "order_pending" });
      expect(venue.account(trader).orderAttempt()).toMatchObject({ state: "pending", reply: { seq: 31 } });
    } finally { routes["POST /orders"] = route; }
  });

  it("keeps an accepted marker without a fill, rest or close outcome unresolved", async () => {
    const venue = service();
    const m = (await venue.markets()).markets[0];
    const route = routes["POST /orders"];
    try {
      routes["POST /orders"] = () => [202, { seq: 31, logged: true, rejected: null, outcome: [{ accepted: 31, market: M, side: "buy", lots: "2" }] }];
      await expect(venue.account(trader).trade({ market: m, side: "Bid", type: "LIMIT", price: "1.5", amount: 0.002, tif: "ioc" }))
        .rejects.toMatchObject({ kind: "network", reason: "order_pending" });
      expect(venue.account(trader).orderAttempt()?.state).toBe("pending");
    } finally { routes["POST /orders"] = route; }
  });

  it("does not queue a second tab's order behind the first request", async () => {
    const occupied = new Set<string>();
    const locks = { request: async (name: string, _options: unknown, use: (lock: unknown) => Promise<unknown>) => {
      if (occupied.has(name)) return use(null);
      occupied.add(name);
      try { return await use({ name }); } finally { occupied.delete(name); }
    } };
    const lock: OrderLock = (key, action) => withBrowserOrderLock(key, action, locks as never);
    const storage = memoryStorage();
    const first = service(storage, lock);
    const second = service(storage, lock);
    const m = (await first.markets()).markets[0];
    let release!: () => void;
    orderBarrier = new Promise<void>((resolve) => { release = resolve; });
    const args = { market: m, side: "Bid" as const, type: "LIMIT" as const, price: "1.5", amount: 0.002 };
    const sending = first.account(trader).place(args);
    try {
      await vi.waitFor(() => expect(called("POST", "/orders")).toHaveLength(1));
      await expect(second.account(trader).place(args)).rejects.toMatchObject({ reason: "order_pending" });
      expect(called("POST", "/orders")).toHaveLength(1);
    } finally { release(); await sending; }
    expect(called("POST", "/orders")).toHaveLength(1);
  });

  it("explains which device to unlock before placing an order and sends nothing", async () => {
    const venue = service();
    const market = (await venue.markets()).markets[0];
    const sealed = keyring.addFromJson(proxy.toJson("secret"));
    const order = venue.account({ ...trader, pair: () => sealed }).place({
      market, side: "Bid", type: "LIMIT", price: "1.5", amount: 0.002,
    });
    await expect(order).rejects.toMatchObject({ kind: "locked", message: expect.stringMatching(/^Unlock this device/i) });
    expect(called("POST", "/orders")).toHaveLength(0);
    expect(called("POST", "/auth/session")).toHaveLength(0);
  });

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
    expect(body.client_id).toMatch(/^0x[0-9a-f]{32}$/);
    expect(body.client_id).not.toBe(`0x${"00".repeat(16)}`);
    const payload = encodeOrder(body as never);
    expect(sr25519Verify(signingMessage(DOMAIN.order, BINDING, payload), body.signature as string, proxy.publicKey)).toBe(true);
    // The next write counts on from the last without asking again.
    await venue.account(trader).cancel("13");
    expect(called("DELETE", "/orders/13")[0].body).toMatchObject({ nonce: 6 });
    expect(called("GET", "/orders")).toHaveLength(1);
  });

  it.each(["before sign", "before send"])("stops an invalidated Advanced approval %s without journaling or posting", async phase => {
    const venue = service(), m = (await venue.markets()).markets[0];
    // Warm the private read session so the only remaining signature is the order's.
    await venue.account(trader).balances();
    const sign = vi.spyOn(proxy, "sign");
    sign.mockClear();
    const approvalValid = vi.fn(() => phase === "before send" && sign.mock.calls.length === 0);
    try {
      await expect(venue.account(trader).place({ market: m, side: "Bid", type: "LIMIT", price: "1.5", amount: "0.002",
        approvalValid })).rejects.toMatchObject({ kind: "invalid", reason: "order_review_changed" });
      expect(approvalValid).toHaveBeenCalledWith(m);
      expect(sign).toHaveBeenCalledTimes(phase === "before send" ? 1 : 0);
      expect(called("POST", "/orders")).toHaveLength(0);
      expect(venue.account(trader).orderAttempt()).toBeNull();
    } finally { sign.mockRestore(); }
  });

  it("sends a market order by its quantity alone", async () => {
    const venue = service();
    const m = (await venue.markets()).markets[0];
    await venue.account(trader).place({ market: m, side: "Ask", type: "MARKET", price: "0", amount: 1 });
    expect(called("POST", "/orders")[0].body).toMatchObject({ side: "sell", order_type: { type: "market", qty: "1000000000000" } });
  });

  it.each(["paused", "stopped", "unreadable"])("stops %s readiness before signing, nonce allocation or journaling an order", async (kind) => {
    const original = routes["GET /healthz"];
    routes["GET /healthz"] = () => [200, kind === "unreadable" ? {} : {
      role: "sequencer", last_ingress_nonce: 40, chain_lag: 0,
      order_entry_open: kind === "stopped", fatal: kind === "stopped",
    }];
    try {
      const venue = service(); const m = (await venue.markets()).markets[0];
      const sign = vi.spyOn(proxy, "sign");
      await expect(venue.account(trader).place({ market: m, side: "Bid", type: "LIMIT", price: "1.5", amount: 0.002 }))
        .rejects.toMatchObject({ kind: "invalid", reason: kind === "unreadable" ? "order_preflight_unavailable" : `order_preflight_${kind}` });
      expect(sign).not.toHaveBeenCalled(); expect(called("POST", "/orders")).toHaveLength(0);
      expect(called("GET", "/orders")).toHaveLength(0);
      expect(venue.account(trader).orderAttempt()).toBeNull();
    } finally { routes["GET /healthz"] = original; }
  });

  it("stops an order before signing while the network records a halt, although the exchange says it is open", async () => {
    const chain = { ...fakeChain(), halted: vi.fn(async () => true) };
    const venue = service(undefined, undefined, chain); const m = (await venue.markets()).markets[0];
    const sign = vi.spyOn(proxy, "sign");
    expect(await venue.orderReadiness()).toMatchObject({ state: "halted" });
    await expect(venue.account(trader).place({ market: m, side: "Bid", type: "LIMIT", price: "1.5", amount: 0.002 }))
      .rejects.toMatchObject({ kind: "invalid", reason: "order_preflight_halted" });
    expect(sign).not.toHaveBeenCalled(); expect(called("POST", "/orders")).toHaveLength(0);
    chain.halted.mockResolvedValue(null as never);
    expect(await venue.orderReadiness()).toMatchObject({ state: "open" });
  });

  it("checks again before the order signature when the nonce read outlives the health check", async () => {
    const originalHealth = routes["GET /healthz"]; const originalOrders = routes["GET /orders"];
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now());
    routes["GET /orders"] = (call) => {
      clock.mockReturnValue(Date.now() + ORDER_READINESS_MAX_AGE_MS);
      routes["GET /healthz"] = () => [200, { role: "sequencer", last_ingress_nonce: 40,
        chain_lag: 0, order_entry_open: false, fatal: false }];
      return originalOrders(call);
    };
    try {
      const venue = service(); const m = (await venue.markets()).markets[0];
      const sign = vi.spyOn(proxy, "sign");
      await expect(venue.account(trader).place({ market: m, side: "Bid", type: "LIMIT", price: "1.5", amount: 0.002 }))
        .rejects.toMatchObject({ reason: "order_preflight_paused" });
      // One signature opened the read session. There is no order signature.
      expect(sign).toHaveBeenCalledTimes(1); expect(called("GET", "/healthz")).toHaveLength(2);
      expect(called("POST", "/orders")).toHaveLength(0); expect(venue.account(trader).orderAttempt()).toBeNull();
    } finally { routes["GET /healthz"] = originalHealth; routes["GET /orders"] = originalOrders; }
  });

  it("does not add a health gate to order cancellation", async () => {
    const original = routes["GET /healthz"];
    routes["GET /healthz"] = () => { throw new Error("health unavailable"); };
    try {
      const venue = service(); await venue.account(trader).cancel("13");
      await venue.account(trader).cancelAll("native-local:7");
      expect(called("DELETE", "/orders/13")).toHaveLength(1); expect(called("DELETE", "/orders")).toHaveLength(1);
      expect(called("GET", "/healthz")).toHaveLength(0);
    } finally { routes["GET /healthz"] = original; }
  });

  it.each([
    [{ amount: 0 }, SIMPLE_TRADE.why.zeroAmount],
    [{ amount: 0.0015 }, "The amount must be a whole multiple of 0.001 Unit."],
    [{ price: "0" }, SIMPLE_TRADE.why.zeroPrice],
    [{ price: "1.0005" }, "The price must be a whole multiple of 0.001 VQ."],
    [{ expiresAtMs: 1 }, ORDER_OPTIONS.check.expiryPassed],
    [{ tif: "ioc", postOnly: true }, ORDER_OPTIONS.check.postOnlyRests],
  ] as const)("identifies the local form check and keeps its correction: %s", async (fields, correction) => {
    const m = await market();
    const error: unknown = await service().account(trader)
      .place({ market: m, side: "Bid", type: "LIMIT", price: "1", amount: 1, ...fields })
      .catch((failure: unknown) => failure);
    expect(error).toMatchObject({ kind: "invalid", reason: "order_form_input" });
    expect(orderFailureText(error)).toBe(correction);
    expect(called("POST", "/orders")).toHaveLength(0);
  });

  it.each([
    ["ZeroQty", { type: "MARKET", amount: "0.000" }, SIMPLE_TRADE.why.zeroAmount],
    ["ZeroQty", { type: "LIMIT", amount: "0" }, SIMPLE_TRADE.why.zeroAmount],
    ["ZeroPrice", { type: "LIMIT", amount: "1" }, SIMPLE_TRADE.why.zeroPrice],
  ] as const)("uses the same checked correction for local and logged %s on Sell", async (reason, fields, correction) => {
    const m = await market();
    const failure: unknown = await service().account(trader)
      .place({ market: m, side: "Ask", price: "0", ...fields })
      .catch((error: unknown) => error);
    expect(failure).toMatchObject({ kind: "invalid", reason: "order_form_input" });
    expect(orderFailureText(failure)).toBe(correction);
    expect(orderFailureText(rejection(reason, "POST /v1/orders"))).toBe(correction);
    expect(called("POST", "/orders")).toHaveLength(0);
  });

  it.each([
    ["amountStep", amountStepMessage, "Unit", "amount"],
    ["priceStep", priceStepMessage, "VQ", "price"],
  ] as const)("sources %s from checked copy without rounding the step", (key, message, ticker, field) => {
    expect(ORDER_OPTIONS.check).toHaveProperty(key, message);
    expect(message("0.000000000000000001", ticker))
      .toBe(`The ${field} must be a whole multiple of 0.000000000000000001 ${ticker}.`);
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
    expect(() => orderFields({ market: m, side: "Bid", type: "LIMIT", price: "1", amount: 0 }, terms)).toThrow(SIMPLE_TRADE.why.zeroAmount);
    expect(() => orderFields({ market: m, side: "Bid", type: "LIMIT", price: "0", amount: 1 }, terms)).toThrow(SIMPLE_TRADE.why.zeroPrice);
    await expect(service().account(trader).place({ market: m, side: "Bid", type: "LIMIT", price: "1", amount: 0.0015 })).rejects.toMatchObject({
      kind: "invalid",
    });
    expect(called("POST", "/orders")).toHaveLength(0);
  });

  it("signs a limit order's time in force, post-only and expiry into the request (api.md section 5.1)", async () => {
    const m = await market();
    const expires = Date.now() + 3_600_000;
    await service().account(trader).place({ market: m, side: "Bid", type: "LIMIT", price: "1", amount: 1, tif: "gtc", postOnly: true, expiresAtMs: expires });
    const body = called("POST", "/orders").at(-1)?.body as Record<string, unknown>;
    expect(body).toMatchObject({ expires_at_ms: expires, order_type: { type: "limit", tif: "gtc", post_only: true } });
    // A default order keeps the reviewed fields, and its request still says no expiry.
    const { terms } = (await service().markets()).lookup.get(m.id)!;
    expect(orderFields({ market: m, side: "Bid", type: "LIMIT", price: "1", amount: 1 }, terms)).not.toHaveProperty("expires_at_ms");
    await service().account(trader).place({ market: m, side: "Bid", type: "LIMIT", price: "1", amount: 1 });
    expect((called("POST", "/orders").at(-1)?.body as Record<string, unknown>).expires_at_ms).toBeNull();
  });

  it("refuses an expiry already past before signing anything", async () => {
    const m = await market();
    const before = called("POST", "/orders").length;
    await expect(service().account(trader).place({ market: m, side: "Bid", type: "LIMIT", price: "1", amount: 1, expiresAtMs: Date.now() - 1 }))
      .rejects.toMatchObject({ kind: "invalid", message: ORDER_OPTIONS.check.expiryPassed });
    expect(called("POST", "/orders")).toHaveLength(before);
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

  it("sends a limit order's time in force and post only flag as asked, and refuses a post only order that may not rest", async () => {
    const m = await market();
    await service().account(trader).place({ market: m, side: "Bid", type: "LIMIT", price: "1.5", amount: 0.002, tif: "ioc" });
    expect(called("POST", "/orders")[0].body?.order_type).toMatchObject({ type: "limit", tif: "ioc", post_only: false });
    await service().account(trader).place({ market: m, side: "Ask", type: "LIMIT", price: "1.5", amount: 0.002, postOnly: true });
    expect(called("POST", "/orders")[1].body?.order_type).toMatchObject({ tif: "gtc", post_only: true });
    await expect(
      service().account(trader).place({ market: m, side: "Ask", type: "LIMIT", price: "1.5", amount: 0.002, postOnly: true, tif: "ioc" })
    ).rejects.toMatchObject({ kind: "invalid", message: ORDER_OPTIONS.check.postOnlyRests });
    expect(called("POST", "/orders")).toHaveLength(2);
  });

  it.each([
    ["zero price", { price: "0", quote_amount: "0" }],
    ["missing maker", { maker_order_id: 0 }],
    ["same maker and taker", { maker_order_id: 31 }],
    ["later maker", { maker_order_id: 32 }],
    ["duplicate close", {}],
    ["blank close", {}],
  ] as const)("keeps a Simple fill unresolved for %s after reopening", async (label, change) => {
    const storage = memoryStorage();
    const venue = service(storage);
    const m = (await venue.markets()).markets[0];
    const original = routes["POST /orders"];
    const close = { closed: 31, reason: label === "blank close" ? "  " : "Remainder" };
    routes["POST /orders"] = () => [202, { seq: 31, logged: true, rejected: null, outcome: [
      { accepted: 31, market: M, side: "buy", lots: "5" },
      { filled: { maker_order_id: 13, taker_order_id: 31, price: "1500", lots: "3",
        base_amount: "3000000000", quote_amount: "4500", maker_fee: "0", taker_fee: "0", ...change } },
      close, ...(label === "duplicate close" ? [close] : []),
    ] }];
    try {
      const order = { market: m, side: "Bid", type: "LIMIT", price: "1.5", amount: 0.005, tif: "ioc" } as const;
      await expect(venue.account(trader).trade(order)).rejects.toMatchObject({ reason: "order_pending" });
      const reopened = service(storage).account(trader);
      expect(reopened.orderAttempt()).toMatchObject({ state: "pending", acknowledged: false });
      await expect(reopened.place(order)).rejects.toMatchObject({ reason: "order_pending" });
      expect(called("POST", "/orders")).toHaveLength(1);
    } finally { routes["POST /orders"] = original; }
  });

  it.each(["1499", "1490"])("checks execution price %s against the market tick", async price => {
    const markets = routes["GET /markets"];
    const placed = routes["POST /orders"];
    routes["GET /markets"] = () => [200, { seq: 1, markets: [{ ...wireMarket(M), tick: "10" }] }];
    routes["POST /orders"] = () => [202, { seq: 31, logged: true, rejected: null, outcome: [
      { accepted: 31, market: M, side: "buy", lots: "5" },
      { filled: { maker_order_id: 13, taker_order_id: 31, price, lots: "3",
        base_amount: "3000000000", quote_amount: String(Number(price) * 3), maker_fee: "0", taker_fee: "0" } },
      { closed: 31, reason: "Remainder" },
    ] }];
    try {
      const venue = service(memoryStorage());
      const account = venue.account(trader);
      const market = (await venue.markets()).markets[0];
      const result = account.trade({ market, side: "Bid", type: "LIMIT", price: "1.5", amount: 0.005, tif: "ioc" });
      if (price === "1490") await expect(result).resolves.toMatchObject({ orderId: 31 });
      else {
        await expect(result).rejects.toMatchObject({ reason: "order_pending" });
        expect(account.orderAttempt()?.state).toBe("pending");
      }
    } finally {
      routes["GET /markets"] = markets;
      routes["POST /orders"] = placed;
    }
  });

  it("reads what a Simple order did from the write's own reply", async () => {
    const m = await market();
    const placed = routes["POST /orders"];
    routes["POST /orders"] = () => [
      202,
      {
        seq: 31,
        logged: true,
        rejected: null,
        outcome: [
          { accepted: 31, market: M, side: "buy", lots: "5" },
          {
            filled: {
              maker_order_id: 13,
              taker_order_id: 31,
              price: "1500",
              lots: "3",
              base_amount: "3000000000",
              quote_amount: "4500",
              maker_fee: "1",
              taker_fee: "6000000",
            },
          },
          { closed: 31, reason: "Remainder" },
        ],
      },
    ];
    const done = await service().account(trader).trade({ market: m, side: "Bid", type: "LIMIT", price: "1.5", amount: 0.005, tif: "ioc" });
    expect(done).toEqual({ orderId: 31, base: "0.003", quote: "0.0045", fee: "0.000006", feeIn: "base", outcome: "part" });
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

  it.each([undefined, "native-local:7"])("does not resend a bulk cancel after a 502 named bad_nonce for %s", async market => {
    const previous = routes["DELETE /orders"];
    routes["DELETE /orders"] = () => [502, { reason: "bad_nonce", error: "private" }];
    try {
      await expect(service().account(trader).cancelAll(market)).rejects.toThrow();
      expect(called("DELETE", "/orders")).toHaveLength(1);
    } finally { routes["DELETE /orders"] = previous; }
  });

  it.each([
    [409, { reason: "bad_nonce", error: "the withdrawal is refused" }],
    [409, { reason: null, error: "the nonce must be greater than the last one" }],
    [409, { reason: "", error: "the nonce must be greater than the last one" }],
    [409, {}],
    [403, { reason: "scope_expired", error: "that main account has not registered" }],
    [503, { reason: "venue_stopped", error: "the log could not be written" }],
    [403, { reason: "bad_nonce" }],
    [202, { seq: 33, logged: true, rejected: "ProxyExpired", outcome: [{ rejected: "ProxyExpired", seq: 33, bulk_cancelled: 0, market: null }] }],
    [202, { seq: 33, logged: false, rejected: "OutOfScopeMarket", outcome: [] }],
    [202, { seq: 33, logged: true, rejected: "OutOfScopeMarket", outcome: [{ bulk_cancelled: 0, market: null }] }],
    [202, { seq: 33, logged: true, rejected: "ProxyExpired", outcome: [{ seq: 30, rejected: "ProxyExpired" }] }],
  ] as const)("keeps an ambiguous bulk refusal unknown for %s %j", async (status, body) => {
    const previous = routes["DELETE /orders"];
    routes["DELETE /orders"] = () => [status, body];
    try {
      await expect(service().account(trader).cancelAll()).rejects.toMatchObject({ kind: "malformed" });
      expect(called("DELETE", "/orders")).toHaveLength(1);
    } finally { routes["DELETE /orders"] = previous; }
  });
  it("preserves the logged bulk refusal when its effect and sequence agree", async () => {
    const previous = routes["DELETE /orders"];
    routes["DELETE /orders"] = () => [202, { seq: 33, logged: true, rejected: "OutOfScopeMarket",
      outcome: [{ seq: 33, rejected: "OutOfScopeMarket" }] }];
    try {
      await expect(service().account(trader).cancelAll()).rejects.toMatchObject({ kind: "rejected", reason: "OutOfScopeMarket" });
      expect(called("DELETE", "/orders")).toHaveLength(1);
    } finally { routes["DELETE /orders"] = previous; }
  });
  it("still retries one confirmed stale nonce on the same bulk market", async () => {
    const previous = routes["DELETE /orders"];
    let count = 0;
    routes["DELETE /orders"] = call => {
      if (count++) return previous(call);
      state.nonce = 9;
      return [409, { reason: "bad_nonce" }];
    };
    try {
      await service().account(trader).cancelAll("native-local:7");
      expect(called("DELETE", "/orders").map(c => [c.body?.nonce, c.body?.market])).toEqual([[5, M], [10, M]]);
    } finally { routes["DELETE /orders"] = previous; }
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
  it.each(["beforeSign", "beforeSend"] as const)("checks cancel context at %s before sending", async (boundary) => {
    const guard = vi.fn(() => { throw new Error("cancel context changed"); });
    await expect(service().account(trader).cancel("13", { [boundary]: guard })).rejects.toThrow("cancel context changed");
    expect(guard).toHaveBeenCalledTimes(1);
    expect(called("DELETE", "/orders/13")).toHaveLength(0);
  });
  it("never starts a cancel after its control was aborted", async () => {
    const stop = new AbortController(); stop.abort(new Error("cancel ended"));
    await expect(service().account(trader).cancel("13", { signal: stop.signal })).rejects.toThrow("cancel ended");
    expect(called("DELETE", "/orders/13")).toHaveLength(0);
  });
  it.each(["empty", "wrong order", "wrong reason", "not logged"])("does not let any cancel caller report success for %s", async mode => {
    const original = routes["DELETE /orders/13"];
    routes["DELETE /orders/13"] = () => [202, { seq: 32, logged: mode !== "not logged", rejected: null,
      outcome: mode === "empty" ? [] : [{ closed: mode === "wrong order" ? 14 : 13,
        reason: mode === "wrong reason" ? "Expired" : "Cancelled" }] }];
    try {
      await expect(service().account(trader).cancel("13")).rejects.toMatchObject({ kind: "malformed", reason: "cancel_unknown" });
      expect(called("DELETE", "/orders/13")).toHaveLength(1);
    } finally { routes["DELETE /orders/13"] = original; }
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
    expect(onTrades.mock.calls[0][0][0]).toMatchObject({ priceText: "1.5", qtyText: "0.002" });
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

  it("asks for the key when the session ends while the orders stream is still up", async () => {
    const venue = service();
    let pair = trader.pair();
    const onFailure = vi.fn();
    const views: AccountOrdersView[] = [];
    const stream = venue.watch.orders({ ...trader, pair: () => pair }, (view) => views.push(view), onFailure);
    await vi.waitFor(() => expect(FakeSocket.made).toHaveLength(1));
    const socket = FakeSocket.made[0];
    socket.send({ stream: "orders", seq: 30, main: state.granted, orders: [] });
    await vi.waitFor(() => expect(views.map((v) => v.seq)).toEqual([30]));
    // The page was loaded again: the saved session still worked, and the key is locked.
    pair = keyring.addFromJson(proxy.toJson("secret"));
    const original = routes["GET /orders"];
    routes["GET /orders"] = () => [401, { error: "invalid token", reason: "bad_token" }];
    state.seq = 32;
    try {
      socket.send({ stream: "orders", seq: 32, main: state.granted, orders: [resting(13, "1")] });
      await vi.waitFor(() => expect(onFailure).toHaveBeenCalled());
    } finally { routes["GET /orders"] = original; }
    expect(onFailure.mock.calls[0][0]).toMatchObject({ kind: "locked", message: unlockToReadMessage() });
    expect(views).toHaveLength(1);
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

describe("funds (api.md §5.3, §7, §11)", () => {
  it("lists the withdrawals once from their stream, each accepted leaf with its lane", async () => {
    const venue = service();
    const read = venue.account(trader).withdrawals();
    await vi.waitFor(() => expect(FakeSocket.made).toHaveLength(1));
    const socket = FakeSocket.made[0];
    expect([socket.url, socket.token]).toEqual(["ws://gateway.test/v1/ws/withdrawals", TOKEN]);
    socket.send({
      stream: "withdrawals",
      seq: 40,
      main: state.granted,
      withdrawals: [
        { snapshot_id: 2, index: 0, asset: "native", amount: "1000000000", accepted: true, status: "accepted", slow_lane_opens_at: 1240 },
        { snapshot_id: 3, index: 1, asset: "local:7", amount: "3000000", accepted: true, status: "accepted", slow_lane_opens_at: 1300 },
        // Proposed, not yet accepted: it is also among the pending, and listed once, there.
        { snapshot_id: 4, index: 0, asset: "native", amount: "5000000000", accepted: false, status: null, slow_lane_opens_at: null },
      ],
      pending: [{ asset: "native", amount: "5000000000", status: "pending" }],
    });
    const rows = await read;
    expect(rows.map((r) => [r.snapshot_id, r.index, r.amount, r.asset.ticker, r.status])).toEqual([
      [undefined, undefined, 0.005, "Unit", "PENDING: waiting for the next snapshot"],
      [3, 1, 3, "VQ", "WAITING: slow lane opens at block 1300 (now 1100)"],
      [2, 0, 0.001, "Unit", "READY: fast lane, paid at once"],
    ]);
    expect(socket.closed).toBe(true);
  });

  const pendingSend = (asset: string) => ({ asset, amount: "90071992547409931", status: "pending" });
  const acceptedSend = (asset: string) => ({
    asset, amount: "2001", snapshot_id: 2, index: 1, accepted: true, status: "accepted", slow_lane_opens_at: 1240,
  });
  const readSends = async (venue: ReturnType<typeof service>, withdrawals: ReturnType<typeof acceptedSend>[], pending: ReturnType<typeof pendingSend>[], main = state.granted) => {
    const next = FakeSocket.made.length;
    const read = venue.account(trader).withdrawals();
    await vi.waitFor(() => expect(FakeSocket.made).toHaveLength(next + 1));
    FakeSocket.made[next].send({ stream: "withdrawals", seq: 40, main, withdrawals, pending });
    return read;
  };

  it("says about how long a send still waits, only when the network gives both the block and the block time", async () => {
    const chain = { ...fakeChain(), blockTimeMs: vi.fn<() => Promise<number | null>>(async () => 12_000) };
    const slow = { ...acceptedSend("native"), snapshot_id: 3 };
    const [waiting, ready] = await readSends(service(undefined, undefined, chain), [acceptedSend("native"), slow], []);
    expect(waiting).toMatchObject({ snapshot_id: 3, opensInMs: 2_400_000 });
    expect(ready).not.toHaveProperty("opensInMs");
    chain.blockTimeMs.mockResolvedValue(null);
    expect((await readSends(service(undefined, undefined, chain), [slow], []))[0]).not.toHaveProperty("opensInMs");
    expect((await readSends(service(undefined, undefined, fakeChain()), [slow], []))[0]).not.toHaveProperty("opensInMs");
  });

  it("refuses collection rows from a different wallet before looking up their claims", async () => {
    const chain = fakeChain();
    const venue = service(undefined, undefined, chain);
    const rows = readSends(venue, [acceptedSend("native")], [pendingSend("native")], "0x" + "33".repeat(32));
    await expect(rows).rejects.toThrow();
    expect(chain.claimRecord).not.toHaveBeenCalled();
  });

  it("keeps pending and accepted sends for an asset outside the catalogue with exact chain units", async () => {
    const chain = fakeChain();
    const venue = service(undefined, undefined, chain);
    await venue.markets();
    const metadata = vi.mocked(chain.assetMeta);
    metadata.mockClear().mockResolvedValue({ symbol: "OLD", name: "Former asset", decimals: 3 });
    const rows = await readSends(venue, [
      acceptedSend("local:42"), { ...acceptedSend("local:77"), accepted: false },
    ], [pendingSend("local:42"), pendingSend("local:7")]);

    expect(rows.map(r => [r.asset.ticker, r.amountText, r.snapshot_id, r.index, r.status])).toEqual([
      ["OLD", "90071992547409.931", undefined, undefined, "PENDING: waiting for the next snapshot"],
      ["VQ", "90071992547.409931", undefined, undefined, "PENDING: waiting for the next snapshot"],
      ["OLD", "2.001", 2, 1, "READY: fast lane, paid at once"],
    ]);
    expect(metadata.mock.calls).toEqual([[42n]]);
    expect(vi.mocked(chain.claimRecord).mock.calls).toEqual([[{ snapshotId: 2, index: 1, asset: "local:42" }]]);
    expect(venue.loadedAsset("local:42")).toBeUndefined();
  });

  it("reads native sends before opening the market catalogue", async () => {
    const chain = fakeChain();
    const venue = service(undefined, undefined, chain);
    const rows = await readSends(venue, [], [pendingSend("native")]);
    expect(rows[0]).toMatchObject({ asset: { id: "native", ticker: "Unit" }, amountText: "90071.992547409931" });
    expect(called("GET", "/markets")).toHaveLength(0);
    expect(chain.allowlist).not.toHaveBeenCalled();
    expect(chain.assetMeta).not.toHaveBeenCalled();
  });

  it.each(["pending", "accepted"])("rejects a partial read when metadata for a send is missing (%s) and recovers on refresh", async (kind) => {
    const chain = fakeChain();
    const venue = service(undefined, undefined, chain);
    await venue.markets();
    const pending = [pendingSend("native")];
    const leaves = kind === "accepted" ? [acceptedSend("local:42")] : [];
    if (kind === "pending") pending.push(pendingSend("local:42"));

    const metadata = vi.mocked(chain.assetMeta);
    metadata.mockClear().mockResolvedValueOnce(null).mockResolvedValueOnce({ symbol: "OLD", name: "Former asset", decimals: 3 });
    await expect(readSends(venue, leaves, pending)).rejects.toMatchObject({ kind: "unavailable" });
    const rows = await readSends(venue, leaves, pending);
    expect(rows.map(r => r.asset.ticker)).toEqual(["Unit", "OLD"]);
    expect(metadata.mock.calls).toEqual([[42n], [42n]]);
  });

  it("lists the deposits the pallet logs, each applied by the venue or not yet", async () => {
    const rows = await service().account(trader).deposits();
    expect(rows.map((r) => [r.asset.ticker, r.amount, r.status])).toEqual([
      ["Unit", 1, "PENDING: the venue has not applied it yet"],
      ["VQ", 5, "CONFIRMED"],
    ]);
    // Read from the chain and /healthz: no session is opened for it.
    expect(called("POST", "/auth/challenge")).toHaveLength(0);
  });

  it("asks for a withdrawal the wallet signs over the wrapped message, with the account's next nonce", async () => {
    const signer = {
      signRaw: vi.fn(async ({ data }: { data: string }) => ({ id: 1, signature: u8aToHex(main.sign(u8aWrapBytes(hexToU8a(data)))) })),
    };
    await service()
      .account(trader)
      .withdraw({ asset: "local:7", amount: "2.5000009" }, walletKey(main.address, signer as never));
    const body = called("POST", "/withdrawals")[0].body!;
    // Cut to VQ's six places, never rounded up.
    expect(body).toMatchObject({ main: ss58(main.address), asset: "local:7", amount: "2500000", nonce: 5 });
    const message = signingMessage(
      DOMAIN.withdraw,
      BINDING,
      encodeWithdraw({ main: main.address, asset: "local:7", amount: 2_500_000n, nonce: 5 })
    );
    expect(signer.signRaw).toHaveBeenCalledWith({ address: main.address, data: u8aToHex(message), type: "bytes" });
    expect(sr25519Verify(u8aWrapBytes(message), body.signature as string, main.publicKey)).toBe(true);
  });

  it("counts a withdrawal from the withdrawal counter and an order from the trading counter (ruling 73)", async () => {
    state.nonce = 40;
    state.withdrawalNonce = 2;
    const signer = {
      signRaw: vi.fn(async ({ data }: { data: string }) => ({ id: 1, signature: u8aToHex(main.sign(u8aWrapBytes(hexToU8a(data)))) })),
    };
    const venue = service();
    const m = (await venue.markets()).markets[0];
    const account = venue.account(trader);
    await account.withdraw({ asset: "local:7", amount: "1" }, walletKey(main.address, signer as never));
    await account.place({ market: m, side: "Bid", type: "LIMIT", price: "1", amount: 1 });
    await account.withdraw({ asset: "local:7", amount: "1" }, walletKey(main.address, signer as never));
    expect(called("POST", "/withdrawals").map((c) => c.body?.nonce)).toEqual([3, 4]);
    expect(called("POST", "/orders")[0].body).toMatchObject({ nonce: 41 });
  });

  it.each([
    ["missing coin", "local:99999", "1", SEND_TO_WALLET.coinDetails],
    ["malformed amount", "native", "12..3", SEND_TO_WALLET.amountError],
    ["invalid suffix", "native", "1.000000000000x", SEND_TO_WALLET.amountError],
    ["overflow", "native", "1" + "0".repeat(27), SEND_TO_WALLET.amountError],
    ["zero amount", "native", "0", SEND_TO_WALLET.amountError],
    ["less than one unit", "native", "0.0000000000001", SEND_TO_WALLET.amountError],
  ])("shows checked send guidance for %s before asking the wallet", async (_, asset, amount, message) => {
    const signer = { signRaw: vi.fn() };
    await expect(
      service().account(trader).withdraw({ asset, amount }, walletKey(main.address, signer as never))
    ).rejects.toMatchObject({ kind: "invalid", message });
    expect(message).toMatch(asset === "native" ? /amount.*zero.*smallest unit/i : /coin.*check/i);
    expect(signer.signRaw).not.toHaveBeenCalled();
    expect(called("POST", "/withdrawals")).toHaveLength(0);
  });

  it("builds a leaf's claim from the proof the gateway serves this account", async () => {
    const venue = service();
    await venue.account(trader).claim({ snapshotId: 2, index: 0 });
    expect(called("GET", "/withdrawals/2/0/proof")[0].auth).toBe(`Bearer ${TOKEN}`);
    expect(chainCalls.claimWithdrawal).toHaveBeenCalledWith(2, leafHex(), [`0x${"11".repeat(32)}`]);
  });
});


it("checks that the wallet context still matches after signing, before sending a withdrawal", async () => {
  const signer = { signRaw: vi.fn(async ({ data }: { data: string }) => ({ id: 1, signature: u8aToHex(main.sign(u8aWrapBytes(hexToU8a(data)))) })) };
  const beforeSign = vi.fn();
  await expect(service().account(trader).withdraw({ asset: "local:7", amount: "1" }, walletKey(main.address, signer as never), {
    beforeSign, beforeSend: () => { throw new Error("wallet changed"); },
  })).rejects.toThrow("wallet changed");
  expect(beforeSign).toHaveBeenCalledOnce(); expect(signer.signRaw).toHaveBeenCalledOnce();
  expect(called("POST", "/withdrawals")).toHaveLength(0);
});
it("reports deposit progress with a public read, without a wallet session", async () => {
  expect(await service().depositProgress("40")).toBe("applied");
  expect(await service().depositProgress("41")).toBe("waiting");
  expect(called("POST", "/auth/challenge")).toHaveLength(0);
});
it("bounds a sent withdrawal even when fetch ignores cancellation and never retries it", async () => {
  const original = answerFetch;
  const posted = vi.fn(); let signal: AbortSignal | null | undefined;
  fakeFetch.mockImplementation((input, init) => {
    if (String(input).endsWith("/withdrawals") && init?.method === "POST") {
      posted(); signal = init.signal; return new Promise(() => {});
    }
    return original(input, init);
  });
  const signer = { signRaw: vi.fn(async ({ data }: { data: string }) => ({ id: 1, signature: u8aToHex(main.sign(u8aWrapBytes(hexToU8a(data)))) })) };
  vi.useFakeTimers();
  try {
    const pending = service().account(trader).withdraw({ asset: "local:7", amount: "1" }, walletKey(main.address, signer as never));
    const failure = expect(pending).rejects.toThrow("timed out");
    await vi.advanceTimersByTimeAsync(45_001); await failure;
    expect(posted).toHaveBeenCalledOnce(); expect(signer.signRaw).toHaveBeenCalledOnce();
    expect(signal?.aborted).toBe(true);
  } finally { fakeFetch.mockImplementation(original); vi.useRealTimers(); }
});
it("keeps the existing safe nonce retry with a new signature after an explicit withdrawal refusal", async () => {
  const original = routes["POST /withdrawals"];
  routes["POST /withdrawals"] = call => {
    if (call.body?.nonce === 5) { state.withdrawalNonce = 9; return [409, { error: "the nonce must be greater than the last one this account used" }]; }
    return original(call);
  };
  const signer = { signRaw: vi.fn(async ({ data }: { data: string }) => ({ id: 1, signature: u8aToHex(main.sign(u8aWrapBytes(hexToU8a(data)))) })) };
  const beforeSign = vi.fn(); const beforeSend = vi.fn();
  try {
    const reply = await service().account(trader).withdraw({ asset: "local:7", amount: "1" }, walletKey(main.address, signer as never), { beforeSign, beforeSend });
    expect(reply.logged).toBe(true);
    expect(called("POST", "/withdrawals").map(call => call.body?.nonce)).toEqual([5, 10]);
    expect(signer.signRaw).toHaveBeenCalledTimes(2); expect(beforeSign).toHaveBeenCalledTimes(2); expect(beforeSend).toHaveBeenCalledTimes(2);
  } finally { routes["POST /withdrawals"] = original; }
});

describe("the forced exit's state (venue ruling 82, sprint 10)", () => {
  // A mock of the chain's reads per src/venue/README.md, "For an adapter, or a mock of this layer".
  it("says why the exit is closed in plain words, with the venue's sentence and the block it opens at", async () => {
    exitAt = exitRecordOf();
    expect(await service().exitStatus()).toEqual({
      state: "closed",
      reason: EXIT_STATUS.reason.DisputeWindowOpen,
      worded: "DisputeWindowOpen",
      refusal: "DisputeWindowOpen",
      refusals: ["DisputeWindowOpen"],
      detail: EXIT_REFUSALS.DisputeWindowOpen,
      opensAt: 80n,
      now: 58n,
    });
  });

  it("says nothing is known about when while the exchange runs or a safety check is open", async () => {
    exitAt = exitRecordOf({ halted: false, haltedSince: null });
    expect(await service().exitStatus()).toMatchObject({ state: "closed", reason: EXIT_STATUS.reason.NotHalted, opensAt: null });
    exitAt = exitRecordOf({ now: 90n, openDisputes: 1 });
    expect(await service().exitStatus()).toMatchObject({
      state: "closed",
      reason: EXIT_STATUS.reason.DisputePending,
      detail: EXIT_REFUSALS.DisputePending,
      opensAt: null,
    });
  });

  it("is open once nothing bars it", async () => {
    // Positive twin of the closed cases: the same reads, past the delay and the window.
    exitAt = exitRecordOf({ now: 90n });
    expect(await service().exitStatus()).toEqual({ state: "open", snapshotId: 7 });
  });

  // Review of sprint 10: a failed read rejected with the chain's sentence, and a runtime from
  // before ruling 82 with a config error naming VENUE_PALLET. Neither is a sentence for the user.
  it.each([
    ["a read the chain did not answer", new VenueError({ kind: "network", message: "the venue chain did not answer for its finalised head" }), "network"],
    ["a runtime with no exit yet", new VenueError({ kind: "config", message: "the chain has no VenueSettlement.exitDelay: check VENUE_PALLET" }), "config"],
    ["anything else", new Error("boom"), "unknown"],
  ])("is unavailable after %s, in the deck's words, keeping only the kind", async (_name, error, kind) => {
    const failing = { ...fakeChain(), exitRecord: vi.fn(async () => { throw error; }) };
    const venue = createVenueService({ config: CONFIG, fetch: fakeFetch as typeof fetch, chain: failing, calls: fakeCalls() });
    const status = await venue.exitStatus();
    expect(status).toEqual({ state: "unavailable", reason: EXIT_STATUS.unreadable, kind });
    expect(JSON.stringify(status)).not.toMatch(/VENUE_PALLET|did not answer|boom/);
  });
});

it("orders adjacent large deposit nonces across assets without losing either reference", async () => {
  const chain = fakeChain();
  vi.mocked(chain.depositLog).mockResolvedValue([
    { asset: "local:7", ingressNonce: 9007199254740992n, amount: 1n },
    { asset: "native", ingressNonce: 9007199254740993n, amount: 1n },
  ]);
  const venue = createVenueService({ config: CONFIG, fetch: fakeFetch as typeof fetch, chain, calls: fakeCalls() });
  const rows = await venue.account(trader).deposits();
  expect(rows.map(row => [row.asset.id, row.ingressNonce])).toEqual([
    ["native", "9007199254740993"], ["local:7", "9007199254740992"],
  ]);
});

describe("durable Send to wallet requests", () => {
  it("records the public request before dispatch and restores the exact amount after a lost reply", async () => {
    const storage = memoryStorage();
    const written = vi.spyOn(storage, "setItem");
    const atDispatch = vi.fn();
    const route = routes["POST /withdrawals"];
    routes["POST /withdrawals"] = call => {
      atDispatch(written.mock.calls.map(([, json]) => json), call.body);
      throw new Error("reply lost");
    };
    try {
      const send = { asset: "local:7", amount: "9007199254.740993" };
      await expect(service(storage).account(trader).withdraw(send, keyFromPair(main))).rejects.toThrow();
      expect(atDispatch).toHaveBeenCalledOnce();
      const [writes, body] = atDispatch.mock.calls[0];
      expect(writes.join(" ")).toContain("9007199254740993");
      expect(writes.join(" ")).not.toContain(body.signature);
      const reloaded = service(storage).account(trader);
      expect(reloaded.withdrawalAttempts()).toEqual([expect.objectContaining({
        main: ss58(main.address), asset: "local:7", amount: "9007199254740993",
        nonce: 5, state: "pending", seq: null,
      })]);
      expect(service(storage).account({ ...trader, mainAddress: proxy.address }).withdrawalAttempts()).toEqual([]);
      const secondKey = keyFromPair(main);
      const signAgain = vi.spyOn(secondKey, "sign");
      await expect(reloaded.withdraw(send, secondKey)).rejects.toMatchObject({ reason: "withdrawal_pending" });
      expect(signAgain).not.toHaveBeenCalled();
      expect(called("POST", "/withdrawals")).toHaveLength(1);
    } finally {
      routes["POST /withdrawals"] = route;
    }
  });

  it("stops before sending when this browser cannot save the public request", async () => {
    const storage = memoryStorage();
    storage.setItem = () => { throw new Error("storage full"); };
    await expect(service(storage).account(trader).withdraw({ asset: "native", amount: "1" }, keyFromPair(main)))
      .rejects.toMatchObject({ reason: "withdrawal_storage" });
    expect(called("POST", "/withdrawals")).toHaveLength(0);
  });

  it("keeps a received request through reload and distinguishes equal amounts by signed nonce", async () => {
    const storage = memoryStorage();
    const account = service(storage).account(trader);
    const send = { asset: "local:7", amount: "2" };
    const original = routes["POST /withdrawals"];
    let seq = 34;
    routes["POST /withdrawals"] = () => [202, { seq: seq++, logged: true, rejected: null, outcome: [] }];
    try {
      await account.withdraw(send, keyFromPair(main));
      await account.withdraw(send, keyFromPair(main));
      const restored = service(storage).account(trader).withdrawalAttempts();
      expect(restored).toHaveLength(2);
      expect(restored).toEqual(expect.arrayContaining([[5, 34], [6, 35]].map(([nonce, seq]) => expect.objectContaining({
        nonce, asset: "local:7", amount: "2000000", state: "requested", seq,
      }))));
      for (const item of restored) {
        expect(item).not.toHaveProperty("withdrawalId");
        expect(item).not.toHaveProperty("signature");
      }
    } finally {
      routes["POST /withdrawals"] = original;
    }
  });
});

describe("sends while the exchange has closed them", () => {
  const health = (fields: object) => () => [200, { role: "sequencer", last_ingress_nonce: 40, chain_lag: 0, order_entry_open: true, fatal: false, ...fields }] as [number, unknown];
  const withHealth = async (route: Route, run: () => Promise<void>) => {
    const original = routes["GET /healthz"]; routes["GET /healthz"] = route;
    try { await run(); } finally { routes["GET /healthz"] = original; }
  };
  it.each([
    ["paused", { order_entry_open: false }, SEND_TO_WALLET.closedBefore],
    ["stopped", { order_entry_open: false, fatal: true }, SEND_TO_WALLET.stoppedBefore],
  ])("does not ask the wallet to sign while new sends are %s", async (_name, fields, message) => {
    const storage = memoryStorage(); const account = service(storage).account(trader);
    const key = keyFromPair(main); const sign = vi.spyOn(key, "sign"); const beforeSign = vi.fn();
    await withHealth(health(fields), async () => {
      await expect(account.withdraw({ asset: "native", amount: "1" }, key, { beforeSign })).rejects.toMatchObject({ kind: "invalid", reason: "withdrawal_preflight_closed", message });
    });
    expect(sign).not.toHaveBeenCalled(); expect(beforeSign).not.toHaveBeenCalled();
    expect(called("POST", "/withdrawals")).toHaveLength(0);
    expect(account.withdrawalAttempts()).toEqual([]);
  });
  it("does not block a send only because the check could not be read", async () => {
    await withHealth(() => [500, { error: "down" }], async () => {
      await service().account(trader).withdraw({ asset: "native", amount: "1" }, keyFromPair(main));
    });
    expect(called("POST", "/withdrawals")).toHaveLength(1);
  });
  it("saves why a send was refused: closed, or an old request number", async () => {
    const original = routes["POST /withdrawals"]; const storage = memoryStorage();
    const send = { asset: "local:7", amount: "1" };
    try {
      for (const reason of ["withdrawals_closed", "entry_budget_reached", "awaiting_recovery", "venue_stopped"]) {
        routes["POST /withdrawals"] = () => [503, { reason }];
        await expect(service(storage).account(trader).withdraw(send, keyFromPair(main))).rejects.toThrow();
        expect(service(storage).account(trader).withdrawalAttempts().at(-1)).toMatchObject({ state: "refused", why: "closed" });
      }
      routes["POST /withdrawals"] = () => [409, { reason: "bad_withdrawal" }];
      await expect(service(storage).account(trader).withdraw(send, keyFromPair(main))).rejects.toThrow();
      expect(service(storage).account(trader).withdrawalAttempts().at(-1)).not.toHaveProperty("why");
      let first = true;
      routes["POST /withdrawals"] = call => {
        if (!first) return original(call);
        first = false; state.withdrawalNonce = 40; return [409, { error: "the nonce must be greater than the last one this account used" }];
      };
      await service(storage).account(trader).withdraw(send, keyFromPair(main));
      expect(service(storage).account(trader).withdrawalAttempts().slice(-2)).toMatchObject([{ state: "refused", why: "number" }, { state: "requested" }]);
    } finally { routes["POST /withdrawals"] = original; }
  });
  it("starts a new list only when the saved one cannot be read, and keeps a copy of the old text", async () => {
    const storage = memoryStorage(); const writes = vi.spyOn(storage, "setItem");
    const account = service(storage).account(trader);
    await account.withdraw({ asset: "native", amount: "1" }, keyFromPair(main));
    const key = writes.mock.calls[0][0];
    await expect(account.resetWithdrawalAttempts()).rejects.toThrow();
    expect(account.withdrawalAttempts()).toHaveLength(1);
    storage.setItem(key, "{damaged");
    expect(() => account.withdrawalAttempts()).toThrow();
    await account.resetWithdrawalAttempts();
    expect(account.withdrawalAttempts()).toEqual([]);
    expect(writes.mock.calls.some(([k, text]) => k !== key && text === "{damaged")).toBe(true);
    await account.withdraw({ asset: "native", amount: "1" }, keyFromPair(main));
    expect(account.withdrawalAttempts()).toMatchObject([{ state: "requested" }]);
  });
  it.each([
    ["treats a pending send with a reason as damage", { state: "pending", why: "closed" }, false],
    ["reads a reason from a later build as a plain refusal", { state: "refused", why: "because" }, true],
  ])("%s", async (_name, fields, readable) => {
    const storage = memoryStorage(); const writes = vi.spyOn(storage, "setItem");
    const account = service(storage).account(trader);
    await account.withdraw({ asset: "native", amount: "1" }, keyFromPair(main));
    const key = writes.mock.calls[0][0]; const saved = JSON.parse(storage.getItem(key)!);
    saved.attempts = [{ ...saved.attempts[0], seq: null, ...fields }]; storage.setItem(key, JSON.stringify(saved));
    if (!readable) expect(() => account.withdrawalAttempts()).toThrow();
    else { expect(account.withdrawalAttempts()[0]).toMatchObject({ state: "refused" }); expect(account.withdrawalAttempts()[0]).not.toHaveProperty("why"); }
  });
  it("holds a send while an unclear one of the same coin is not among those the user checked, also after the signature", async () => {
    const original = routes["POST /withdrawals"]; const storage = memoryStorage(); const account = service(storage).account(trader);
    routes["POST /withdrawals"] = () => { throw Error("no reply"); };
    try { await expect(account.withdraw({ asset: "native", amount: "2" }, keyFromPair(main))).rejects.toThrow(); }
    finally { routes["POST /withdrawals"] = original; }
    const [{ nonce }] = account.withdrawalAttempts();
    const key = keyFromPair(main); const sign = vi.spyOn(key, "sign");
    await expect(account.withdraw({ asset: "native", amount: "3", checked: [] }, key)).rejects.toMatchObject({ reason: "withdrawal_changed" });
    expect(sign).not.toHaveBeenCalled();
    await account.withdraw({ asset: "local:7", amount: "3", checked: [] }, keyFromPair(main));
    await account.withdraw({ asset: "native", amount: "3", checked: [nonce] }, keyFromPair(main));
    // Another tab's send turns unclear while this wallet prompt is open.
    const slow = { ...key, sign: async (payload: Uint8Array) => {
      routes["POST /withdrawals"] = () => { throw Error("no reply"); };
      try { await service(storage).account(trader).withdraw({ asset: "native", amount: "5" }, keyFromPair(main)).catch(() => undefined); }
      finally { routes["POST /withdrawals"] = original; }
      return keyFromPair(main).sign(payload);
    } };
    const sent = called("POST", "/withdrawals").length;
    await expect(account.withdraw({ asset: "native", amount: "4", checked: [nonce] }, slow)).rejects.toMatchObject({ reason: "withdrawal_changed" });
    expect(called("POST", "/withdrawals")).toHaveLength(sent + 1);
  });
  it("keeps every damaged text it replaces", async () => {
    const storage = memoryStorage(); const writes = vi.spyOn(storage, "setItem");
    const account = service(storage).account(trader);
    await account.withdraw({ asset: "native", amount: "1" }, keyFromPair(main));
    const key = writes.mock.calls[0][0];
    for (const text of ["{first", "{second", "{third"]) { storage.setItem(key, text); await account.resetWithdrawalAttempts(); }
    const copies = new Set(writes.mock.calls.filter(([k]) => k !== key).map(([k]) => storage.getItem(k)));
    expect(copies).toEqual(new Set(["{first", "{second", "{third"]));
  });
  it("does not start a new list when the browser drops the copy without an error", async () => {
    const storage = memoryStorage(); const put = storage.setItem.bind(storage); let key = "";
    storage.setItem = (k, v) => { key ||= k; put(k, v); };
    const account = service(storage).account(trader);
    await account.withdraw({ asset: "native", amount: "1" }, keyFromPair(main));
    put(key, "{damaged"); storage.setItem = (k, v) => { if (k === key) put(k, v); };
    await expect(account.resetWithdrawalAttempts()).rejects.toThrow(SEND_TO_WALLET.resetFailed);
    expect(storage.getItem(key)).toBe("{damaged");
  });
  it("does not start a new list when the copy cannot be saved", async () => {
    const storage = memoryStorage(); const put = storage.setItem.bind(storage); let key = "";
    storage.setItem = (k, v) => { key ||= k; put(k, v); };
    const account = service(storage).account(trader);
    await account.withdraw({ asset: "native", amount: "1" }, keyFromPair(main));
    put(key, "{damaged"); storage.setItem = () => { throw Error("full"); };
    await expect(account.resetWithdrawalAttempts()).rejects.toThrow();
    expect(storage.getItem(key)).toBe("{damaged");
  });
});

describe("withdrawal recovery boundaries", () => {
  it("allows a different send after a lost reply and never gives it the unresolved request's nonce", async () => {
    const storage = memoryStorage();
    const original = routes["POST /withdrawals"];
    try {
      routes["POST /withdrawals"] = () => { throw Error("no reply"); };
      await expect(service(storage).account(trader).withdraw({ asset: "native", amount: "2" }, keyFromPair(main))).rejects.toThrow();
      routes["POST /withdrawals"] = original;
      const account = service(storage).account(trader);
      await account.withdraw({ asset: "native", amount: "3" }, keyFromPair(main));
      expect(called("POST", "/withdrawals").map(call => call.body?.nonce)).toEqual([5, 6]);
      expect(account.withdrawalAttempts().map(a => a.state)).toEqual(["pending", "requested"]);
    } finally { routes["POST /withdrawals"] = original; }
  });
  it("records the refused nonce separately when the exchange allows a fresh signature", async () => {
    const original = routes["POST /withdrawals"];
    routes["POST /withdrawals"] = call => {
      if (call.body?.nonce === 5) { state.withdrawalNonce = 9; return [409, { error: "the nonce must be greater than the last one this account used" }]; }
      return original(call);
    };
    try {
      const account = service().account(trader);
      await account.withdraw({ asset: "local:7", amount: "1" }, keyFromPair(main));
      expect(account.withdrawalAttempts().map(a => [a.nonce, a.state])).toEqual([[5, "refused"], [10, "requested"]]);
    } finally { routes["POST /withdrawals"] = original; }
  });
  it("checks for conflicting writes from another tab while the signature is open", async () => {
    const storage = memoryStorage();
    const lock = vi.fn<OrderLock>(async (_key, acquire) => acquire());
    const account = service(storage, lock).account(trader);
    const second = service(storage, lock).account(trader);
    const send = { asset: "local:7", amount: "1" };
    const signing = keyFromPair(main);
    const delayed = { ...signing, sign: async (payload: Uint8Array) => {
      await second.withdraw(send, signing);
      return signing.sign(payload);
    } };
    await expect(account.withdraw(send, delayed)).rejects.toThrow();
    expect(lock).toHaveBeenCalled();
    expect(called("POST", "/withdrawals")).toHaveLength(1);
  });
  it("keeps an uncertain send pending when the saved record is unreadable or cannot be updated", async () => {
    const storage = memoryStorage();
    const put = storage.setItem.bind(storage);
    let key = "";
    storage.setItem = (k, value) => { if (key) throw Error("full"); key = k; put(k, value); };
    const account = service(storage).account(trader);
    const send = { asset: "local:7", amount: "1" };
    await expect(account.withdraw(send, keyFromPair(main))).rejects.toMatchObject({ reason: "withdrawal_storage_after_send" });
    expect(account.withdrawalAttempts()[0].state).toBe("pending");
    put(key, "{");
    await expect(account.withdraw(send, keyFromPair(main))).rejects.toMatchObject({ reason: "withdrawal_storage" });
    expect(called("POST", "/withdrawals")).toHaveLength(1);
  });
});

it("requires a readable write before sending even if the storage API returns normally", async () => {
  const storage = memoryStorage();
  storage.setItem = () => {};
  await expect(service(storage).account(trader).withdraw({ asset: "native", amount: "1" }, keyFromPair(main)))
    .rejects.toMatchObject({ reason: "withdrawal_storage" });
  expect(called("POST", "/withdrawals")).toHaveLength(0);
});

it("leaves no pending send when the wallet changes after signing", async () => {
  const account = service().account(trader);
  await expect(account.withdraw({ asset: "native", amount: "1" }, keyFromPair(main), {
    beforeSend: () => { throw Error("wallet changed"); },
  })).rejects.toThrow("wallet changed");
  expect(account.withdrawalAttempts()).toEqual([]);
  expect(called("POST", "/withdrawals")).toHaveLength(0);
});

describe("saved withdrawal review", () => {
  const record = { index: 0, asset: "local:7", amount: "2000000" };
  it.each([
    ["different amount", null, [{ withdrawal_recorded: { ...record, amount: "3000000" } }]],
    ["different coin", null, [{ withdrawal_recorded: { ...record, asset: "native" } }]],
    ["duplicate records", null, [{ withdrawal_recorded: record }, { withdrawal_recorded: record }]],
    ["conflicting refusal", "InsufficientFunds", [{ withdrawal_recorded: record }]],
    ["order effect", null, [{ resting: 7, remaining_lots: "2" }]],
    ["unnamed refusal", "", []],
    ["blank refusal", "   ", []],
  ] as const)("keeps a contradictory reply pending (%s)", async (_label, rejected, outcome) => {
    const original = routes["POST /withdrawals"];
    routes["POST /withdrawals"] = () => [202, { seq: 34, logged: true, rejected, outcome }];
    const account = service().account(trader);
    try {
      await expect(account.withdraw({ asset: "local:7", amount: "2" }, keyFromPair(main))).rejects.toMatchObject({ kind: "malformed" });
      expect(account.withdrawalAttempts()[0]).toMatchObject({ state: "pending", seq: null });
    } finally { routes["POST /withdrawals"] = original; }
  });
  it("retains a consistent recorded effect without treating its position as a payout ID", async () => {
    const original = routes["POST /withdrawals"];
    routes["POST /withdrawals"] = () => [202, { seq: 34, logged: true, rejected: null, outcome: [{ withdrawal_recorded: record }] }];
    const account = service().account(trader);
    try {
      await account.withdraw({ asset: "local:7", amount: "2" }, keyFromPair(main));
      const [saved] = account.withdrawalAttempts();
      expect(saved).toMatchObject({ state: "requested", seq: 34 });
      expect(saved).not.toHaveProperty("withdrawalId");
    } finally { routes["POST /withdrawals"] = original; }
  });
  it("rejects unreadable coin metadata before the wallet signs or the gateway receives a send", async () => {
    const chain = fakeChain();
    chain.assetMeta.mockResolvedValue({ symbol: " ", name: "coin", decimals: 6 });
    const account = service(undefined, undefined, chain).account(trader);
    const key = keyFromPair(main);
    const sign = vi.spyOn(key, "sign");
    await expect(account.withdraw({ asset: "local:7", amount: "2" }, key)).rejects.toThrow();
    expect(sign).not.toHaveBeenCalled();
    expect(called("POST", "/withdrawals")).toHaveLength(0);
    expect(account.withdrawalAttempts()).toEqual([]);
  });
});

it.each([
  [409, { reason: "bad_nonce", error: "the withdrawal is refused" }],
  [409, { reason: "bad_withdrawal", error: "the nonce must be greater than the last one" }],
  [409, { reason: "", error: "the nonce must be greater than the last one" }],
  [409, { reason: null, error: "the nonce must be greater than the last one" }],
  [503, { reason: "withdrawals_closed", error: "the log could not be written" }],
  [202, { seq: 34, logged: true, rejected: "   ", outcome: [] }],
  [202, { seq: 0, logged: true, rejected: "InsufficientFunds", outcome: [] }],
  [202, { seq: 0, logged: true, rejected: null, outcome: [] }],
] as const)("keeps conflicting wallet send evidence pending after reopening (%s %j)", async (status, body) => {
  const original = routes["POST /withdrawals"];
  routes["POST /withdrawals"] = () => [status, body];
  try {
    const storage = memoryStorage();
    const key = keyFromPair(main);
    const sign = vi.spyOn(key, "sign");
    const send = { asset: "local:7", amount: "2" };
    await expect(service(storage).account(trader).withdraw(send, key)).rejects.toThrow();
    expect(sign).toHaveBeenCalledOnce();
    const reopened = service(storage).account(trader);
    expect(reopened.withdrawalAttempts()).toMatchObject([{ state: "pending", seq: null }]);
    await expect(reopened.withdraw(send, key)).rejects.toMatchObject({ reason: "withdrawal_pending" });
    expect(sign).toHaveBeenCalledOnce();
    expect(called("POST", "/withdrawals")).toHaveLength(1);
  } finally { routes["POST /withdrawals"] = original; }
});

it.each([[503, "bad_nonce"], [409, "unrecognized_retry_reason"], [500, "bad_withdrawal"]])(
  "keeps an ambiguous HTTP response pending without a new signature (%s %s)", async (status, reason) => {
    const original = routes["POST /withdrawals"];
    routes["POST /withdrawals"] = () => [Number(status), { reason, error: "unconfirmed" }];
    try {
      const account = service().account(trader);
      const key = keyFromPair(main);
      const sign = vi.spyOn(key, "sign");
      await expect(account.withdraw({ asset: "local:7", amount: "2" }, key)).rejects.toThrow();
      expect(sign).toHaveBeenCalledOnce();
      expect(called("GET", "/orders")).toHaveLength(1);
      expect(called("POST", "/withdrawals")).toHaveLength(1);
      expect(account.withdrawalAttempts()[0]).toMatchObject({ state: "pending", seq: null });
    } finally { routes["POST /withdrawals"] = original; }
  }
);

it("keeps a previously saved zero sequence pending without rewriting history or signing again", async () => {
  const storage = memoryStorage();
  const writes = vi.spyOn(storage, "setItem");
  const send = { asset: "native", amount: "1" };
  await service(storage).account(trader).withdraw(send, keyFromPair(main));
  const [key] = writes.mock.calls[0];
  const saved = JSON.parse(storage.getItem(key)!);
  saved.attempts[0].seq = 0;
  storage.setItem(key, JSON.stringify(saved));
  writes.mockClear();
  const account = service(storage).account(trader);
  expect(account.withdrawalAttempts()).toMatchObject([{ state: "pending", seq: null }]);
  const signer = keyFromPair(main);
  const sign = vi.spyOn(signer, "sign");
  await expect(account.withdraw(send, signer)).rejects.toMatchObject({ reason: "withdrawal_pending" });
  expect(sign).not.toHaveBeenCalled();
  expect(writes).not.toHaveBeenCalled();
  expect(called("POST", "/withdrawals")).toHaveLength(1);
});

it("keeps corrupt saved history intact even when storage accepts new writes", async () => {
  const storage = memoryStorage();
  const writes = vi.spyOn(storage, "setItem");
  const account = service(storage).account(trader);
  await account.withdraw({ asset: "native", amount: "1" }, keyFromPair(main));
  const [key] = writes.mock.calls[0];
  storage.setItem(key, "{");
  writes.mockClear();
  const signer = keyFromPair(main);
  const sign = vi.spyOn(signer, "sign");
  await expect(account.withdraw({ asset: "native", amount: "2" }, signer)).rejects.toMatchObject({ reason: "withdrawal_storage" });
  expect(storage.getItem(key)).toBe("{");
  expect(writes).not.toHaveBeenCalled();
  expect(sign).not.toHaveBeenCalled();
  expect(called("POST", "/withdrawals")).toHaveLength(1);
});

it.each(["snapshot", "index", "coin", "amount", "revoked"])("holds the collection call when the proof differs from the review (%s)", async kind => {
  const original = routes["GET /withdrawals/2/0/proof"];
  routes["GET /withdrawals/2/0/proof"] = call => {
    const [status, proof] = original(call);
    return [status, { ...(proof as object), ...(kind === "snapshot" ? { snapshot_id: 3 } : kind === "revoked" ? { status: "revoked" } : {}) }];
  };
  try {
    const account = service().account(trader);
    const expected = { snapshotId: 2, index: 0, asset: kind === "coin" ? "local:7" : "native", units: kind === "amount" ? "1" : "1000000000" };
    if (kind === "index") {
      routes["GET /withdrawals/2/1/proof"] = routes["GET /withdrawals/2/0/proof"];
      expected.index = 1;
    }
    await expect(account.claim(expected)).rejects.toThrow();
    expect(chainCalls.claimWithdrawal).not.toHaveBeenCalled();
  } finally {
    routes["GET /withdrawals/2/0/proof"] = original;
    delete routes["GET /withdrawals/2/1/proof"];
  }
});

it("uses the configured chain to find signed records without a wallet or gateway call", async () => {
  const chain = fakeChain();
  const target = { genesis: G, before: "48" };
  const page = { first: "47", last: "40", finalizedHash: G, finalizedHeight: "495", records: [] };
  vi.mocked(chain.tradeSnapshotPage).mockResolvedValue(page);
  await expect(service(undefined, undefined, chain).tradeSnapshotPage(target)).resolves.toBe(page);
  expect(chain.tradeSnapshotPage).toHaveBeenCalledWith(target);
  expect(chain.registered).not.toHaveBeenCalled();
  expect(fakeFetch).not.toHaveBeenCalled();
});

it("uses the configured reader for a selected trade snapshot without requesting a wallet session", async () => {
  const chain = fakeChain();
  const target = { genesis: G, snapshotId: "12", blockNumber: "452" };
  const anchor = { ...target, outcomesRoot: G, finalizedHash: G, finalizedHeight: "495", governance: false, status: "accepted" } as const;
  vi.mocked(chain.tradeSnapshotAnchor).mockResolvedValue(anchor);
  await expect(service(undefined, undefined, chain).tradeSnapshotAnchor(target)).resolves.toBe(anchor);
  expect(chain.tradeSnapshotAnchor).toHaveBeenCalledWith(target);
  expect(chain.registered).not.toHaveBeenCalled();
});
