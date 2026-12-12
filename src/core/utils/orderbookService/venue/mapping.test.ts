import { describe, expect, it } from "vitest";

import type { HistoryOrder, Market as WireMarket, RestingOrder, Trade as WireTrade } from "@/venue/wire";

import type { Asset } from "../types";
import {
  appMarketId,
  currentOrder,
  fillSummary,
  lotsByOrder,
  toBalance,
  toLevels,
  toMarket,
  toOpenOrder,
  toPastOrder,
  toPublicTrade,
  toTicker,
  toUserTrade,
  venueMarketId,
} from "./mapping";

const UNIT: Asset = { id: "native", ticker: "Unit", name: "Unit", decimal: 12 };
const VQ: Asset = { id: "local:7", ticker: "VQ", name: "Venue Quote", decimal: 6 };
const WIRE: WireMarket = {
  id: "native_local:7",
  base: "native",
  quote: "local:7",
  tick: "1",
  lot: "1000000000",
  min_notional: "1",
  maker_fee_bps: 10,
  taker_fee_bps: 20,
  enabled: true,
};
const { market, terms } = toMarket(WIRE, UNIT, VQ);
const ME = "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY";
const THEM = "5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty";
const TRADER = "5FWfmDT88qLPSKT4iUQTryNVwPxyBc43NHuyDV8cSsxxjPR6";

const fill = (o: Partial<WireTrade> = {}): WireTrade => ({
  seq: 19,
  ts_ms: 1_759_159_000_000,
  market: WIRE.id,
  price: "1000",
  lots: "2",
  base_amount: "2000000000",
  quote_amount: "2000",
  maker_order_id: 13,
  taker_order_id: 19,
  maker_side: "sell",
  maker: ME,
  taker: THEM,
  maker_fee: "2",
  taker_fee: "4000000",
  ...o,
});
const past = (o: Partial<HistoryOrder> = {}): HistoryOrder => ({
  order_id: 13,
  ts_ms: 1_790_000_000_000,
  market: WIRE.id,
  side: "sell",
  price: "1000",
  qty: "6000000000",
  tif: "gtc",
  post_only: false,
  outcome: "resting",
  filled_lots: "0",
  client_id: `0x${"00".repeat(16)}`,
  ...o,
});
const resting: RestingOrder = {
  order_id: 13,
  market: WIRE.id,
  side: "sell",
  price: "1000",
  remaining_lots: "4",
  reserved: "4000000000",
  client_id: `0x${"00".repeat(16)}`,
  expires_at_ms: null,
};

describe("market ids (api.md §2)", () => {
  it("join the same asset ids with '-' in the app, the form lib/orders/cancellable splits", () => {
    expect(appMarketId("native_local:7")).toBe("native-local:7");
    expect(venueMarketId("native-local:7")).toBe("native_local:7");
    expect(venueMarketId(appMarketId("local:1_local:22"))).toBe("local:1_local:22");
  });
});

describe("toMarket (api.md §8)", () => {
  it("gives the steps a person reads: one tick of price and one lot of size", () => {
    expect(market).toMatchObject({
      id: "native-local:7",
      name: "Unit/VQ",
      price_tick_size: 0.001,
      qty_step_size: 0.001,
      minPrice: 0.001,
      minQty: 0.001,
      minVolume: 0.000001,
      basePrecision: 3,
      quotePrecision: 3,
      orderTerms: { lot: "1000000000", tick: "1", minNotional: "1" },
    });
    expect(market.maxVolume).toBe(Number.POSITIVE_INFINITY);
    expect(terms).toMatchObject({ venueId: WIRE.id, lot: 1_000_000_000n, tick: 1n, minNotional: 1n, enabled: true });
  });
});

describe("book and trades", () => {
  it("shows levels as [price, size] text in whole tokens", () => {
    expect(toLevels([{ price: "1500", lots: "2500" }], terms)).toEqual([["1.5", "2.5"]]);
  });

  it("shows a fill at its price and size, with its time", () => {
    expect(toPublicTrade(fill(), terms)).toEqual({ price: 1, qty: 0.002, priceText: "1", qtyText: "0.002", isReverted: false, timestamp: new Date(1_759_159_000_000) });
  });

  it("reads my side and my fee from whether I made or took the fill", () => {
    const made = toUserTrade(fill(), terms, market, ME);
    // The maker sold, so received quote, and its fee is in quote units.
    expect(made).toMatchObject({ side: "Ask", fee: 0.000002, qty: 0.002, price: 1, quote_qty: "0.002", tradeId: "19:13:19" });
    const took = toUserTrade(fill(), terms, market, THEM);
    // The taker bought, so received base, and its fee is in base units.
    expect(took).toMatchObject({ side: "Bid", fee: 0.000004 });
    expect(took.execution).toEqual({ role: "taker", price: "1000", lots: "2" });
    expect(made.execution).toEqual({ role: "maker", price: "1000", lots: "2" });
  });
});

describe("toTicker (api.md §12)", () => {
  it("keeps the last fill and leaves the 24-hour figures unknown, never zero", () => {
    const t = toTicker({ market: WIRE.id, bid: "900", ask: "1000", last_price: "1500", last_lots: "1" }, terms);
    expect(t).toEqual({
      market: "native-local:7",
      open: null,
      close: 1.5,
      closeText: "1.5",
      high: null,
      low: null,
      baseVolume: null,
      quoteVolume: null,
      currentPrice: 1.5,
    });
    expect(toTicker({ market: WIRE.id, bid: null, ask: null, last_price: null, last_lots: null }, terms).close).toBeNull();
  });
});

describe("orders (api.md §9)", () => {
  it("sizes an open order from its history row: placed 6 lots, 4 left, 2 filled", () => {
    const o = toOpenOrder(resting, past(), terms, market, TRADER);
    expect(o).toMatchObject({
      orderId: "13",
      price: 1,
      side: "Ask",
      status: "OPEN",
      type: "LIMIT",
      quantity: "0.006",
      filledQuantity: "0.002",
      tradeAddress: TRADER,
    });
    expect(o.timestamp.getTime()).toBe(1_790_000_000_000);
    // The venue reports neither, so neither is invented.
    expect(o.averagePrice).toBeNaN();
    expect(o.fee).toBeNaN();
  });

  it("without a history row knows only what is left, and not when it was placed", () => {
    const o = toOpenOrder(resting, undefined, terms, market, TRADER);
    expect(o).toMatchObject({ quantity: "0.004", filledQuantity: "0" });
    expect(o.timestamp.getTime()).toBeNaN();
  });

  it("names each outcome as the app's statuses do", () => {
    const status = (o: Partial<HistoryOrder>) => toPastOrder(past(o), terms, market, TRADER).status;
    expect(status({ outcome: "resting" })).toBe("OPEN");
    expect(status({ outcome: "filled", filled_lots: "6" })).toBe("CLOSED");
    expect(status({ outcome: "rejected" })).toBe("REJECTED");
    // Closed after a fill is a cancelled remainder; closed with nothing filled is a cancel.
    expect(status({ outcome: "closed", filled_lots: "2" })).toBe("CLOSED");
    expect(status({ outcome: "closed", filled_lots: "0" })).toBe("CANCELLED");
  });

  it("shows a market order with no price as unknown, never 0", () => {
    const o = toPastOrder(past({ price: null, tif: null, post_only: null, outcome: "filled", filled_lots: "6" }), terms, market, TRADER);
    expect(o.type).toBe("MARKET");
    expect(o.price).toBeNaN();
    expect(o).toMatchObject({ quantity: "0.006", filledQuantity: "0.006" });
  });
});

describe("the order as it stands now (api.md §9)", () => {
  it("counts each order's lots across its fills, as maker and as taker", () => {
    const lots = lotsByOrder([fill(), fill({ seq: 20, taker_order_id: 20, lots: "3" })]);
    expect(lots.get(13)).toBe(5n);
    expect(lots.get(19)).toBe(2n);
    expect(lots.get(20)).toBe(3n);
  });

  it("takes a resting order's fill from the book, not from the row written at entry", () => {
    const now = currentOrder(past(), resting, undefined, terms);
    expect(now).toMatchObject({ outcome: "resting", filled_lots: "2" });
  });

  it("tells an order that rested at entry and has left the book by its fills", () => {
    // Placed 6 lots, rested, then: all 6 traded; 2 traded and the rest cancelled; none traded.
    expect(currentOrder(past(), undefined, 6n, terms)).toMatchObject({ outcome: "filled", filled_lots: "6" });
    expect(currentOrder(past(), undefined, 2n, terms)).toMatchObject({ outcome: "closed", filled_lots: "2" });
    expect(currentOrder(past(), undefined, undefined, terms)).toMatchObject({ outcome: "closed", filled_lots: "0" });
    expect(toPastOrder(currentOrder(past(), undefined, undefined, terms), terms, market, TRADER).status).toBe("CANCELLED");
  });

  it("keeps what the entry settled: a fill, a close or a rejection", () => {
    for (const row of [past({ outcome: "filled", filled_lots: "6" }), past({ outcome: "rejected" })]) {
      expect(currentOrder(row, undefined, 9n, terms)).toBe(row);
    }
  });
});

describe("toBalance", () => {
  it("shows free and reserved in whole tokens", () => {
    expect(toBalance({ asset: "local:7", free: "100000000", reserved: "1500000" }, VQ)).toEqual({ asset: VQ, free: 100, reserved: 1.5, freeText: "100", reservedText: "1.5" });
  });
});

describe("fillSummary", () => {
  const accepted = { accepted: 40, market: "native_local:7", side: "sell" as const, lots: "2" };
  const filled = (taker: number, lots: string) => ({
    filled: {
      maker_order_id: 7,
      taker_order_id: taker,
      price: "1500",
      lots,
      base_amount: String(BigInt(lots) * 1_000_000_000n),
      quote_amount: String(BigInt(lots) * 1500n),
      maker_fee: "1",
      taker_fee: "3",
    },
  });
  const reply = (outcome: unknown[]) => ({ seq: 40, logged: true, rejected: null, outcome }) as never;

  it("is all when every lot filled, with the seller's fee in the quote coin", () => {
    expect(fillSummary(reply([accepted, filled(40, "2")]), terms, "sell")).toEqual({
      orderId: 40,
      base: "0.002",
      quote: "0.003",
      fee: "0.000003",
      feeIn: "quote",
      outcome: "all",
    });
  });

  it("is none when nothing filled and the rest was closed", () => {
    expect(fillSummary(reply([accepted, { closed: 40, reason: "Remainder" }]), terms, "sell").outcome).toBe("none");
  });

  it("is resting when the order went on the book", () => {
    expect(fillSummary(reply([accepted, { resting: 40, remaining_lots: "2" }]), terms, "sell").outcome).toBe("resting");
  });

  it("counts only the fills this order took, not another order's", () => {
    const s = fillSummary(reply([accepted, filled(40, "1"), filled(99, "1"), { closed: 40, reason: "Remainder" }]), terms, "sell");
    expect(s.outcome).toBe("part");
    expect(s.base).toBe("0.001");
  });

  it("does not claim nothing happened when the reply does not name the order", () => {
    // A logged write whose reply carries no accepted effect: what it did is unknown, not "none".
    expect(fillSummary(reply([filled(40, "1")]), terms, "buy")).toMatchObject({ orderId: null, outcome: "unknown" });
  });
});

it("keeps exact price and held balance text through the venue boundary", () => {
  const large = "9007199254740993123456";
  const ticker = { market: WIRE.id, bid: null, ask: null, last_price: large, last_lots: "1" };
  expect(toTicker(ticker, terms).closeText).toBe("9007199254740993123.456");
  expect(toTicker({ ...ticker, last_price: null }, terms).closeText).toBeNull();
  expect(toBalance({ asset: VQ.id, free: "0", reserved: large }, VQ).reservedText).toBe("9007199254740993.123456");
});

describe("trade history proceeds in the coin received", () => {
  it.each([
    ["sell", ME, "VQ", "0.002", "0.000002", "0.001998"],
    ["sell", THEM, "Unit", "0.002", "0.000004", "0.001996"],
    ["buy", ME, "Unit", "0.002", "0.000000000002", "0.001999999998"],
  ] as const)("maps %s maker side for %s", (maker_side, account, coin, gross, fee, net) => {
    expect(toUserTrade(fill({ maker_side }), terms, market, account)).toMatchObject({ received: { coin, gross, fee, net } });
  });
  it("subtracts one smallest unit from a sell beyond floating point precision", () => {
    const row = fill({ maker_side: "buy", quote_amount: "9007199254740993000001", taker_fee: "1" });
    expect(toUserTrade(row, terms, market, THEM)).toMatchObject({
      received: { coin: "VQ", gross: "9007199254740993.000001", fee: "0.000001", net: "9007199254740993" },
    });
  });
  it.each([["0", "0.002"], ["2000", "0"], ["2001", null]])("handles a reported fee of %s", (fee, net) => {
    expect(toUserTrade(fill({ maker_fee: fee! }), terms, market, ME)).toMatchObject({ received: { net } });
  });
  it("does not attribute proceeds without an unambiguous party and received coin", () => {
    for (const row of [
      toUserTrade(fill(), terms, market, TRADER), toUserTrade(fill({ taker: ME }), terms, market, ME),
      toUserTrade(fill(), terms, { ...market, quoteAsset: { ...VQ, ticker: "" } }, ME),
    ]) expect(row).not.toHaveProperty("received", expect.anything());
  });
});

it("keeps both executed amounts from the gateway in their own coin units", () => {
  const wire = fill({ base_amount: "9007199254740993000000000001", quote_amount: "9007199254740993000002" });
  expect(toUserTrade(wire, terms, market, ME)).toMatchObject({
    base_qty: "9007199254740993.000000000001", quote_qty: "9007199254740993.000002",
  });
});

it("keeps the decimal price of a fill and of a past limit order", () => {
  const price = "9007199254740993123456";
  expect(toUserTrade(fill({ price }), terms, market, ME).priceText).toBe("9007199254740993123.456");
  expect(toPastOrder(past({ price }), terms, market, TRADER).priceText).toBe("9007199254740993123.456");
  expect(toPastOrder(past({ price: null }), terms, market, TRADER).priceText).toBeNull();
});

it.each([true, false])("keeps the book's decimal price and remaining lots with history present: %s", hasHistory => {
  const order = toOpenOrder(
    { ...resting, price: "9007199254740993123456", remaining_lots: "9007199254740993001" },
    hasHistory ? past({ qty: "9007199254740993002000000000" }) : undefined,
    terms, market, TRADER
  );
  expect(order.priceText).toBe("9007199254740993123.456");
  expect(order.remainingQuantity).toBe("9007199254740993.001");
});

it("preserves the public trade price and lot size beyond safe integer precision", () => {
  const row = toPublicTrade(fill({ price: "9007199254740993123456", lots: "9007199254740993001" }), terms);
  expect(row).toMatchObject({ priceText: "9007199254740993123.456", qtyText: "9007199254740993.001" });
});
