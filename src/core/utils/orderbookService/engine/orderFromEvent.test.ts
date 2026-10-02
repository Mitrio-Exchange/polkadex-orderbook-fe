import { describe, it, expect } from "vitest";

import type { MarketBase } from "./../types";
import { orderFromEvent } from "./orderFromEvent";
import { isPlaceholderMarket } from "../../../helpers/placeholderMarket";

/*
 * The payload below is the engine's OrderEvent exactly as serialised
 * (Orderbook-Backend engine/src/appsync_client.rs, OrderEvent::from_order):
 * every field a String, abbreviated keys, `m` = TradingPair Display
 * "base-quote", enums Debug-formatted. If the engine changes this struct, this
 * fixture is what should change with it.
 */
const engineEvent = (over: Record<string, string> = {}) =>
  JSON.stringify({
    type: "Order",
    u: "esrJNKDP4tvAkGMC9Su2VYTAycU2NpY4Hm2X3ULTWuHoabV4B",
    cid: "0x00000000000000000000000000000000000000000000000000000000000000ab",
    id: "0x1f3e5c7a9b2d4f6e8a0c2e4a6b8d0f1e3c5a7b9d1f3e5c7a9b2d4f6e8a0c2e4a",
    t: "1759400000123",
    m: "PDEX-1",
    s: "Bid",
    ot: "LIMIT",
    st: "OPEN",
    p: "1.25",
    q: "10",
    afp: "0",
    fq: "0",
    fee: "0",
    stid: "42",
    qoq: "0",
    ...over,
  });

const PDEX_USDT = { id: "PDEX-1", name: "PDEXUSDT" } as unknown as MarketBase;
const markets = [PDEX_USDT];

describe("orderFromEvent reads the engine's real payload", () => {
  it("maps every field that drives Open Orders and the notices", () => {
    /*
      THE DEFECT. The inline mapper this replaces read item.status,
      item.side, item.filled_quantity and item.pair.base.asset. On this payload
      every one of them is undefined, so a new resting order was removed from
      Open Orders instead of added and no fill notice could ever fire.
    */
    const order = orderFromEvent(engineEvent(), markets);
    expect(order).not.toBeNull();
    expect(order).toMatchObject({
      tradeAddress: "esrJNKDP4tvAkGMC9Su2VYTAycU2NpY4Hm2X3ULTWuHoabV4B",
      market: PDEX_USDT,
      status: "OPEN",
      side: "Bid",
      type: "LIMIT",
      price: 1.25,
      quantity: "10",
      filledQuantity: "0",
      isReverted: false,
    });
    expect(order?.orderId).toMatch(/^0x1f3e/);
  });

  it("reads a string timestamp as milliseconds, not as an Invalid Date", () => {
    const order = orderFromEvent(engineEvent(), markets);
    expect(order?.timestamp.getTime()).toBe(1_759_400_000_123);
  });

  it("carries a partial fill through, which is what the fill notice keys on", () => {
    const order = orderFromEvent(
      engineEvent({ st: "OPEN", fq: "4", afp: "1.25", fee: "0.005" }),
      markets
    );
    expect(order?.filledQuantity).toBe("4");
    expect(order?.averagePrice).toBe(1.25);
    expect(order?.fee).toBe(0.005);
  });

  it("reads CLOSED and CANCELLED", () => {
    expect(orderFromEvent(engineEvent({ st: "CLOSED" }), markets)?.status).toBe("CLOSED");
    expect(orderFromEvent(engineEvent({ st: "CANCELLED" }), markets)?.status).toBe("CANCELLED");
  });
});

describe("orderFromEvent degrades instead of throwing", () => {
  it("gives an unknown market a usable placeholder, not {}", () => {
    /*
      `{}` threw on the first market.baseAsset.ticker read, which took the
      whole Open Orders table down for one order on a market the list had not
      loaded yet.
    */
    const order = orderFromEvent(engineEvent({ m: "PDEX-999" }), markets);
    expect(order).not.toBeNull();
    expect(isPlaceholderMarket(order!.market as never)).toBe(true);
  });

  it("returns null for anything it cannot classify", () => {
    for (const raw of [
      "{not json",
      "null",
      "42",
      JSON.stringify({ type: "Order" }),
      engineEvent({ st: "PENDING" }),
      engineEvent({ s: "Sideways" }),
    ]) {
      expect(orderFromEvent(raw, markets)).toBeNull();
    }
  });
});
