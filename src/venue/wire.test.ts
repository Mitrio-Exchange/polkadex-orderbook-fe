// @vitest-environment node
// Node, not jsdom: under jsdom util-crypto computes SS58 checksums wrongly (two Uint8Array realms).
import { u8aToHex } from "@polkadot/util";
import { decodeAddress } from "@polkadot/util-crypto";
import { describe, expect, it } from "vitest";

import { VenueError } from "./errors";
import {
  parseAccountOrders,
  parseBalances,
  parseBook,
  parseChallenge,
  parseHealth,
  parseMarkets,
  parseProof,
  parseSession,
  parseStreamMessage,
  parseWriteReply,
} from "./wire";

/*
 * The payloads of api.md §4, §5.1, §7, §8, §9, §12 and §14, field for field, with the accounts the
 * document elides ("5D...") filled in with real ones: //Alice as the maker, //Bob as the taker.
 */
const ALICE = "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY";
const BOB = "5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty";
const BOB_PROXY = "5C7whn5ZMJjkA74e51jMLK99RbqCo4BFKpLse5zgcU8zry3a";

const TRADE = {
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
  taker: BOB,
  maker_fee: "2",
  taker_fee: "4000000",
};

const malformed = (run: () => unknown): string => {
  try {
    run();
  } catch (error) {
    if (error instanceof VenueError && error.kind === "malformed") return error.message;
    throw error;
  }
  throw new Error("expected a malformed reply");
};

describe("replies, as api.md gives them", () => {
  it("§14 health is five fields", () => {
    const body = { role: "sequencer", last_ingress_nonce: 14, chain_lag: 0, order_entry_open: true, fatal: false };
    expect(parseHealth(body, "health")).toEqual(body);
  });

  it("§8 markets, book and a trade", () => {
    const markets = {
      seq: 12,
      markets: [
        {
          id: "native_local:7",
          base: "native",
          quote: "local:7",
          tick: "1",
          lot: "1000000000",
          min_notional: "1",
          maker_fee_bps: 10,
          taker_fee_bps: 20,
          enabled: true,
        },
      ],
    };
    expect(parseMarkets(markets, "markets")).toEqual(markets);
    const book = {
      seq: 26,
      market: "native_local:7",
      depth: 5,
      bids: [{ price: "900", lots: "5" }],
      asks: [
        { price: "1000", lots: "6" },
        { price: "1100", lots: "10" },
      ],
    };
    const { depth, ...levels } = book;
    expect(depth).toBe(5);
    expect(parseBook(book, "book")).toEqual(levels);
  });

  it("§9 an account's orders, with state and history kept apart, and its balances", () => {
    const orders = {
      seq: 26,
      main: ALICE,
      nonce: 3,
      withdrawal_nonce: 1,
      total_orders: 1,
      offset: 0,
      limit: 100,
      orders: [
        {
          order_id: 13,
          market: "native_local:7",
          side: "sell",
          price: "1000",
          remaining_lots: "6",
          reserved: "6000000000",
          client_id: `0x${"00".repeat(16)}`,
          expires_at_ms: null,
        },
      ],
      history: [
        {
          order_id: 13,
          ts_ms: 1790000000000,
          market: "native_local:7",
          side: "sell",
          price: "1000",
          qty: "600000000000",
          tif: "gtc",
          post_only: false,
          outcome: "resting",
          filled_lots: "0",
          client_id: `0x${"00".repeat(16)}`,
        },
        // A market order's history row has no price, tif or post_only (journal OrderRecord::view).
        {
          order_id: 21,
          ts_ms: 1790000001000,
          market: "native_local:7",
          side: "buy",
          price: null,
          qty: "2000000000",
          tif: null,
          post_only: null,
          outcome: "filled",
          filled_lots: "2",
          client_id: `0x${"00".repeat(16)}`,
        },
      ],
    };
    expect(parseAccountOrders(orders, "orders")).toEqual(orders);
    // §6, ruling 73: a gateway from before the ruling keeps one counter, which withdrawals then use.
    const { withdrawal_nonce: _, ...older } = orders;
    expect(parseAccountOrders(older, "orders").withdrawal_nonce).toBe(3);
    expect(() => parseAccountOrders({ ...orders, withdrawal_nonce: "1" }, "orders")).toThrow(/withdrawal_nonce is not a whole number/);
    const balances = {
      seq: 26,
      main: ALICE,
      balances: [
        { asset: "native", free: "94000000000000", reserved: "6000000000" },
        { asset: "local:7", free: "100000000000000", reserved: "0" },
      ],
    };
    expect(parseBalances(balances, "balances")).toEqual(balances);
  });

  it("§4 the challenge and the session", () => {
    const challenge = {
      challenge: `0x${"07".repeat(32)}`,
      expires_at_ms: 1790000060000,
      chain_genesis_hash: `0x${"5A".repeat(32)}`,
      venue_id: 0,
      sign: "sr25519 over blake2_256(...)",
    };
    expect(parseChallenge(challenge, "challenge")).toEqual({
      challenge: challenge.challenge,
      expires_at_ms: challenge.expires_at_ms,
      chain_genesis_hash: `0x${"5a".repeat(32)}`,
      venue_id: 0,
    });
    const session = { token: `0x${"ab".repeat(32)}`, main: BOB, proxy: BOB_PROXY, expires_at_ms: 1790003600000 };
    expect(parseSession(session, "session")).toEqual(session);
  });

  it("§5.1 a write's reply keeps the core's verdict and every effect, known or not", () => {
    const reply = {
      seq: 13,
      logged: true,
      rejected: null,
      outcome: [
        { accepted: 13, market: "native_local:7", side: "sell", lots: "10" },
        { resting: 13, remaining_lots: "10" },
        { filled: { maker_order_id: 9, taker_order_id: 13, price: "1000", lots: "1", base_amount: "1000000000", quote_amount: "1000", maker_fee: "1", taker_fee: "2000000" } },
        { closed: 13, reason: "Cancelled" },
        { bulk_cancelled: 0, market: null },
        { effect: "FeesDistributed { .. }" },
      ],
    };
    expect(parseWriteReply(reply, "reply")).toEqual(reply);
    const rejected = { seq: 14, logged: true, rejected: "PriceNotOnTick", outcome: [{ rejected: "PriceNotOnTick", seq: 14 }] };
    expect(parseWriteReply(rejected, "reply")).toEqual(rejected);
    const unknown = { seq: 15, logged: true, rejected: null, outcome: [{ something_new: 1 }] };
    expect(parseWriteReply(unknown, "reply").outcome).toEqual([{ effect: '{"something_new":1}' }]);
  });
  it.each([
    { closed: 13, reason: "Cancelled", rejected: "ProxyExpired", seq: 14 },
    { rejected: "ProxyExpired", seq: 14, bulk_cancelled: 0, market: null },
    { closed: 13, reason: "Cancelled", effect: "future" },
    { withdrawal_recorded: { index: 1, asset: "native", amount: "12" }, rejected: "NoFunds", seq: 14 },
  ])("never chooses the first of two effect tags in %j", entry => {
    const reply = { seq: 14, logged: true, rejected: null, outcome: [entry] };
    expect(malformed(() => parseWriteReply(reply, "reply"))).toMatch(/effect/i);
  });
});

describe("§7 a withdrawal proof", () => {
  const bob = u8aToHex(decodeAddress(BOB)).slice(2);
  // formats.md §1: index 0, withdrawal_id (Bob, 1), Bob, Native, 1000000000.
  const leaf = `0x00000000${bob}0100000000000000${bob}00${"00ca9a3b"}${"00".repeat(12)}`;
  const reply = {
    seq: 26,
    snapshot_id: 2,
    index: 0,
    accepted: true,
    status: "accepted",
    slow_lane_opens_at: 1240,
    withdrawal: leaf,
    account: BOB,
    asset: "native",
    amount: "1000000000",
    proof: [`0x${"aa".repeat(32)}`, `0x${"bb".repeat(32)}`],
  };

  it("carries the decoded leaf beside the fields it agrees with", () => {
    expect(parseProof(reply, "proof").leaf).toEqual({
      index: 0,
      withdrawal_id: { account: BOB, nonce: 1 },
      account: BOB,
      asset: "native",
      amount: "1000000000",
    });
    expect(parseProof({ ...reply, status: null, slow_lane_opens_at: null }, "proof").status).toBeNull();
  });

  it("refuses a leaf that says another amount, account or index than the reply", () => {
    expect(malformed(() => parseProof({ ...reply, amount: "1000000001" }, "proof"))).toMatch(/disagrees/);
    expect(malformed(() => parseProof({ ...reply, account: ALICE }, "proof"))).toMatch(/disagrees/);
    expect(malformed(() => parseProof({ ...reply, index: 1 }, "proof"))).toMatch(/disagrees/);
    expect(malformed(() => parseProof({ ...reply, withdrawal: `${leaf}00` }, "proof"))).toMatch(/not a Withdrawal/);
  });
});

describe("shapes this client does not expect are malformed, and say where", () => {
  it("an amount sent as a JSON number", () => {
    const markets = { seq: 1, markets: [{ id: "native_local:7", base: "native", quote: "local:7", tick: 1 }] };
    expect(malformed(() => parseMarkets(markets, "GET /v1/markets"))).toBe("GET /v1/markets.markets[0].tick is not a decimal amount");
  });

  it("a missing seq, a leading zero, a non-canonical market and an account that does not decode", () => {
    expect(malformed(() => parseBalances({ main: ALICE, balances: [] }, "b"))).toBe("b.seq is not a whole number");
    expect(malformed(() => parseBalances({ seq: 1, main: ALICE, balances: [{ asset: "native", free: "01", reserved: "0" }] }, "b"))).toMatch(/free/);
    expect(malformed(() => parseBook({ seq: 1, market: "Native_local:7", bids: [], asks: [] }, "b"))).toMatch(/market/);
    expect(malformed(() => parseBalances({ seq: 1, main: "5D...", balances: [] }, "b"))).toMatch(/b\.main is not an account/);
  });

  it("an unreadable effect fails the reply, while a well-formed unknown one does not", () => {
    expect(malformed(() => parseWriteReply({ seq: 1, logged: true, rejected: null, outcome: [{ accepted: "13" }] }, "r"))).toMatch(
      /outcome\[0\]\.accepted/
    );
  });
});

describe("§12 stream messages", () => {
  const text = (value: unknown) => JSON.stringify(value);

  it("reads each stream's message, a single fill or ticker as a list of one", () => {
    const book = { stream: "book", seq: 26, market: "native_local:7", bids: [{ price: "900", lots: "5" }], asks: [{ price: "1000", lots: "6" }] };
    expect(parseStreamMessage("book", text(book))).toEqual({ seq: 26, market: "native_local:7", bids: book.bids, asks: book.asks });
    expect(parseStreamMessage("trades", text({ stream: "trades", ...TRADE }))).toEqual({ seq: 19, market: "native_local:7", trades: [TRADE] });
    expect(parseStreamMessage("trades", text({ stream: "trades", seq: 26, market: "native_local:7", trades: [TRADE] }))).toEqual({
      seq: 26,
      market: "native_local:7",
      trades: [TRADE],
    });
    const quiet = { market: "native_local:7", bid: null, ask: null, last_price: null, last_lots: null };
    expect(parseStreamMessage("ticker", text({ stream: "ticker", seq: 26, ...quiet }))).toEqual({ seq: 26, tickers: [quiet] });
    expect(parseStreamMessage("ticker", text({ stream: "ticker", seq: 26, tickers: [quiet] }))).toEqual({ seq: 26, tickers: [quiet] });
    const balances = { stream: "balances", seq: 26, main: ALICE, balances: [{ asset: "native", free: "1", reserved: "0" }] };
    expect(parseStreamMessage("balances", text(balances))).toEqual({ seq: 26, main: ALICE, balances: balances.balances });
    expect(parseStreamMessage("orders", text({ stream: "orders", seq: 26, main: ALICE, orders: [] }))).toEqual({ seq: 26, main: ALICE, orders: [] });
  });

  it("reads the withdrawals stream: the leaves with their lanes, and the requests still pending", () => {
    const leaf = { snapshot_id: 2, index: 0, asset: "native", amount: "1000000000", accepted: true, status: "accepted", slow_lane_opens_at: 1240 };
    const unread = { ...leaf, snapshot_id: 3, accepted: false, status: null, slow_lane_opens_at: null };
    const message = { stream: "withdrawals", seq: 26, main: ALICE, withdrawals: [leaf, unread], pending: [{ asset: "local:7", amount: "5", status: "pending" }] };
    expect(parseStreamMessage("withdrawals", text(message))).toEqual({
      seq: 26,
      main: ALICE,
      withdrawals: [leaf, unread],
      pending: [{ asset: "local:7", amount: "5" }],
    });
    const wrong = { ...message, withdrawals: [{ ...leaf, status: "paid" }] };
    expect(malformed(() => parseStreamMessage("withdrawals", text(wrong)))).toMatch(/status/);
  });

  it("reads a lag notice, which carries no seq", () => {
    expect(parseStreamMessage("book", text({ stream: "book", lagged: 12 }))).toEqual({ lagged: 12 });
  });

  it("reads a heartbeat on any stream, and refuses one without a seq", () => {
    expect(parseStreamMessage("orders", text({ stream: "heartbeat", seq: 30 }))).toEqual({ heartbeat: 30 });
    expect(parseStreamMessage("ticker", text({ stream: "heartbeat", seq: 0 }))).toEqual({ heartbeat: 0 });
    expect(malformed(() => parseStreamMessage("book", text({ stream: "heartbeat" })))).toMatch(/heartbeat\.seq/);
  });

  it("refuses another stream's message, a binary frame and text that is not JSON", () => {
    expect(malformed(() => parseStreamMessage("book", text({ stream: "ticker", seq: 1, tickers: [] })))).toMatch(/names ticker/);
    expect(malformed(() => parseStreamMessage("book", new ArrayBuffer(4)))).toMatch(/not text/);
    expect(malformed(() => parseStreamMessage("book", "{"))).toMatch(/not JSON/);
  });
});
