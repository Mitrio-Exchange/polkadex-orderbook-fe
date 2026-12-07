import { describe, expect, it } from "vitest";

import { toUserTrade, type Terms } from "@/core/utils/orderbookService/venue/mapping";
import type { Market } from "@/core/utils/orderbookService/types";

import tradesPage1 from "./fixtures/myTrades.page1.json";
import tradesPage2 from "./fixtures/myTrades.page2.json";
import { fromAppTrade, fromWireTrade, mergeTrades } from "./merge";
import { readTrade } from "./rows";
import { tradeId } from "./tradeId";

const [I1, I2] = tradesPage1.data.venueTrades.nodes.map((n, i) => readTrade(n, `t${i}`));
const I3 = readTrade(tradesPage2.data.venueTrades.nodes[0], "t3");

// The gateway's wire trade (api.md section 8), the real field names src/venue/wire.ts reads.
const wire = (seq: number, makerOrder: number, takerOrder: number, tsMs: number) => ({
  seq,
  ts_ms: tsMs,
  market: "native_local:1",
  price: "2500000",
  lots: "40",
  base_amount: "40000000000000",
  quote_amount: "100000000",
  maker_order_id: makerOrder,
  taker_order_id: takerOrder,
  maker_side: "sell" as const,
  maker: "5FHneW46xGXgs5mUiveU4sbTyGBzmstUspZC92UhjJM694ty",
  taker: "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY",
  maker_fee: "100000",
  taker_fee: "40000000000",
});

// The same trade as the gateway reported it before its snapshot was accepted.
const G1 = wire(100, 97, 100, I1.tsMs);
// A newer trade the indexer has not reached yet.
const G4 = wire(230, 210, 230, I3.tsMs + 60_000);

describe("trade ids agree across sources", () => {
  it("the gateway mapping and the indexer build the same id from the same numbers", () => {
    const terms: Terms = { venueId: "native_local:1", lot: 1_000_000_000_000n, tick: 1n, baseDecimals: 12, quoteDecimals: 6, minNotional: 0n, enabled: true };
    const mapped = toUserTrade(G1, terms, {} as Market, G1.taker);
    expect(mapped.tradeId).toBe(I1.id);
    expect(fromWireTrade(G1)?.id).toBe(I1.id);
    expect(fromAppTrade(mapped)).toEqual({ id: I1.id, seq: 100n, tsMs: I1.tsMs });
    expect(tradeId(100, 97, 100)).toBe("100:97:100");
  });
});

describe("mergeTrades", () => {
  it("dedupes by trade id, the indexer's row winning, and sorts by the trade's own time", () => {
    const { rows, rejected } = mergeTrades([G4, G1], [I3, I1, I2], fromWireTrade, { revocationsChecked: true });
    expect(rejected).toBe(0);
    expect(rows.map((r) => [r.id, r.source])).toEqual([
      ["100:97:100", "indexer"],
      ["101:99:101", "indexer"],
      ["205:150:205", "indexer"],
      ["230:210:230", "gateway"],
    ]);
    expect(rows[0].trade).toBe(I1);
    expect(rows[3].trade).toBe(G4);
  });

  it("before the indexer has anything, the gateway's rows alone, marked as the gateway's", () => {
    const { rows } = mergeTrades([G4, G1], [], fromWireTrade, { revocationsChecked: true });
    expect(rows.map((r) => [r.id, r.source])).toEqual([
      ["100:97:100", "gateway"],
      ["230:210:230", "gateway"],
    ]);
  });

  it("orders by time first, then seq, then fill", () => {
    const sameTime = I1.tsMs;
    const a = { ...I2, tsMs: sameTime, seq: "101", fill: 1, id: "101:99:101" };
    const b = { ...I2, tsMs: sameTime, seq: "101", fill: 0, id: "101:98:101", makerOrder: "98" };
    const c = { ...I1, tsMs: sameTime, seq: "9", id: "9:97:9" };
    // seq is compared as a number: 9 before 100.
    const { rows } = mergeTrades([], [a, I1, b, c], fromWireTrade, { revocationsChecked: true });
    expect(rows.map((r) => r.id)).toEqual(["9:97:9", "100:97:100", "101:98:101", "101:99:101"]);
  });

  it("a gateway-only row at the same time and seq goes after the indexer's fills (it has no fill index)", () => {
    const g = wire(101, 50, 101, I2.tsMs);
    const { rows } = mergeTrades([g], [I2], fromWireTrade, { revocationsChecked: true });
    expect(rows.map((r) => [r.id, r.source])).toEqual([
      ["101:99:101", "indexer"],
      ["101:50:101", "gateway"],
    ]);
  });

  it("the app's own Trade merges the same way", () => {
    const appTrade = { tradeId: "230:210:230", timestamp: new Date(G4.ts_ms) };
    const dup = { tradeId: I1.id, timestamp: new Date(I1.tsMs) };
    const { rows } = mergeTrades([appTrade, dup], [I1], fromAppTrade, { revocationsChecked: true });
    expect(rows.map((r) => [r.id, r.source])).toEqual([
      [I1.id, "indexer"],
      ["230:210:230", "gateway"],
    ]);
  });

  it("a gateway row whose id or time cannot be read is left out and counted, never given a time", () => {
    const bad = [
      { tradeId: "abc", timestamp: new Date(1) },
      { tradeId: "1:2:3", timestamp: new Date(Number.NaN) },
      { tradeId: "01:2:3", timestamp: new Date(1) },
    ];
    const { rows, rejected } = mergeTrades(bad, [I1], fromAppTrade, { revocationsChecked: true });
    expect(rejected).toBe(3);
    expect(rows.map((r) => r.id)).toEqual([I1.id]);
    expect(fromWireTrade({ ...G1, ts_ms: -1 })).toBeNull();
    expect(fromWireTrade({ ...G1, seq: 1.5 })).toBeNull();
  });
});

describe("proof", () => {
  it("an indexer row without a verified outcomes file is unproven even after a revocation read", () => {
    const revoked = { ...I2, revoked: true };
    const { rows } = mergeTrades<ReturnType<typeof wire>>([], [I1, revoked], fromWireTrade, { revocationsChecked: true });
    const byId = new Map(rows.map((r) => [r.id, r]));
    expect(byId.get(I1.id)).toMatchObject({ source: "indexer", proven: false });
    expect(byId.get(I2.id)).toMatchObject({ source: "indexer", proven: false });
  });
});
