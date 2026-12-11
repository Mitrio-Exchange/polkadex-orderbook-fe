import { describe, expect, it } from "vitest";

import myDeposits from "./fixtures/myDeposits.json";
import myOrders from "./fixtures/myOrders.json";
import tradesPage1 from "./fixtures/myTrades.page1.json";
import myWithdrawals from "./fixtures/myWithdrawals.json";
import health from "./fixtures/health.json";
import { RowProblem, readDeposit, readHealth, readOrder, readTrade, readWithdrawal } from "./rows";

const TRADE = tradesPage1.data.venueTrades.nodes[0];
const ORDER = myOrders.data.venueOrders.nodes.find((o) => o.id === "99")!;
const MARKET_ORDER = myOrders.data.venueOrders.nodes.find((o) => o.type === "market")!;
const DEPOSIT = myDeposits.data.venueDeposits.nodes[0];
const BRIDGE_DEPOSIT = myDeposits.data.venueDeposits.nodes[1];
const WITHDRAWAL = myWithdrawals.data.venueWithdrawals.nodes[0];

const refused = (fn: () => unknown, where: string) => {
  let caught: unknown;
  try {
    fn();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(RowProblem);
  expect((caught as RowProblem).where).toBe(where);
};

describe("the fixture rows are the shapes these tests assume", () => {
  it("each reads without a problem", () => {
    expect(readTrade(TRADE, "t").id).toBe("100:97:100");
    expect(readOrder(ORDER, "o").outcome).toBe("resting");
    expect(readOrder(MARKET_ORDER, "o").price).toBeNull();
    expect(readDeposit(DEPOSIT, "d").extrinsicHash).toMatch(/^0x/);
    expect(readDeposit(BRIDGE_DEPOSIT, "d").extrinsicHash).toBeNull();
    expect(readWithdrawal(WITHDRAWAL, "w").index).toBe(0);
    expect(readHealth(health.data._metadata, "m").targetHeight).toBe("4842");
  });
});

describe("trades", () => {
  it("keeps amounts and ids as digit strings and the time as a number", () => {
    const t = readTrade(TRADE, "t");
    expect(t).toMatchObject({ seq: "100", price: "2500000", makerFee: "100000", tsMs: Number(TRADE.tsMs) });
  });

  it("lowercases hex keys", () => {
    expect(readTrade({ ...TRADE, maker: TRADE.maker.toUpperCase().replace("0X", "0x") }, "t").maker).toBe(TRADE.maker);
  });

  it.each([
    ["price", undefined],
    ["price", null],
    ["price", 2500000],
    ["price", "-1"],
    ["price", "01"],
    ["price", "1e6"],
    ["price", ""],
    ["lots", "1.5"],
    ["makerFee", "abc"],
    ["quoteAmount", String(1n << 128n)],
    ["seq", 100],
    ["seq", String(1n << 64n)],
    ["fill", "0"],
    ["fill", -1],
    ["tsMs", 1794995881123],
    ["tsMs", "99999999999999999"],
    ["makerSide", "Bid"],
    ["maker", "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY"],
    ["taker", "0x1234"],
    ["market", "PDEX/USDT"],
    ["market", "native-local:1"],
    ["snapshotId", null],
    ["id", "100:97:101"],
    ["id", 1],
    ["revoked", undefined],
    ["revoked", "false"],
  ])("refuses %s = %j, never coerces it", (field, value) => {
    refused(() => readTrade({ ...TRADE, [field]: value }, "row"), `row.${field}`);
  });

  it("refuses a row that is not an object", () => {
    refused(() => readTrade(null, "row"), "row");
    refused(() => readTrade([TRADE], "row"), "row");
  });
});

describe("orders", () => {
  it("refuses a limit price attached to a market order", () => {
    expect(() => readOrder({ ...MARKET_ORDER, price: "3" }, "order")).toThrow(/price/);
  });

  it("reads a market order without a price, and a limit order needs one", () => {
    expect(readOrder(MARKET_ORDER, "o")).toMatchObject({ type: "market", price: null, filledLots: "40" });
    refused(() => readOrder({ ...ORDER, price: null }, "row"), "row.price");
  });

  it.each([
    ["outcome", "open"],
    ["outcome", ""],
    ["type", "stop"],
    ["side", "BUY"],
    ["account", "esqZdrqhgH8zy1wqYh1aLKoRyoRWLFbX9M62eKfaTAoK67pJ5"],
    ["id", "0099"],
    ["reason", 7],
    ["revoked", null],
    ["filledLots", "31"],
  ])("refuses %s = %j", (field, value) => {
    refused(() => readOrder({ ...ORDER, [field]: value }, "row"), `row.${field}`);
  });

  it("reads an empty reason as no reason", () => {
    expect(readOrder({ ...ORDER, reason: "" }, "o").reason).toBeNull();
    expect(readOrder({ ...ORDER, reason: "PostOnlyWouldCross" }, "o").reason).toBe("PostOnlyWouldCross");
  });

  it("accepts each outcome name the gateway or INDEXER.md uses", () => {
    for (const outcome of ["resting", "filled", "cancelled", "closed", "rejected"]) {
      expect(readOrder({ ...ORDER, outcome }, "o").outcome).toBe(outcome);
    }
  });
});

describe("deposits and withdrawals", () => {
  it("dates a deposit from its zoned time, never the browser's zone", () => {
    expect(readDeposit(DEPOSIT, "d").timeMs).toBe(Date.parse("2026-11-18T09:54:00Z"));
    // SubQuery writes Date as timestamp without time zone, in UTC: read as UTC.
    expect(readDeposit({ ...DEPOSIT, timestamp: "2026-11-18T09:54:00" }, "d").timeMs).toBe(Date.parse("2026-11-18T09:54:00Z"));
    expect(readDeposit({ ...DEPOSIT, timestamp: "2026-11-18T09:54:00.123" }, "d").timeMs).toBe(Date.parse("2026-11-18T09:54:00.123Z"));
    expect(readDeposit({ ...DEPOSIT, timestamp: "2026-11-18 09:54:00" }, "d").timeMs).toBe(Date.parse("2026-11-18T09:54:00Z"));
    expect(readDeposit({ ...DEPOSIT, timestamp: "2026-11-18T10:54:00+01:00" }, "d").timeMs).toBe(Date.parse("2026-11-18T09:54:00Z"));
    expect(readDeposit({ ...DEPOSIT, timestamp: "2026-11-18T09:54:00Z" }, "d").timeMs).toBe(Date.parse("2026-11-18T09:54:00Z"));
  });

  it.each([
    ["timestamp", "2026-11-18"],
    ["timestamp", "2026-11-18T09:54"],
    ["timestamp", 1794995640000],
    ["timestamp", "2026-13-45T99:99:99Z"],
    ["amount", "0.5"],
    ["asset", "USDT"],
    ["asset", "local:01"],
    ["extrinsicHash", "0xabc"],
    ["id", "4791-3"],
    ["id", "4790"],
    ["blockNumber", 4790],
  ])("refuses a deposit's %s = %j", (field, value) => {
    refused(() => readDeposit({ ...DEPOSIT, [field]: value }, "row"), `row.${field === "blockNumber" ? "blockNumber" : field}`);
  });

  it("an empty extrinsic hash is a bridge arrival, not a malformed row", () => {
    expect(readDeposit({ ...DEPOSIT, extrinsicHash: "" }, "d").extrinsicHash).toBeNull();
  });

  it.each([
    ["id", "12-1"],
    ["index", "0"],
    ["recipient", null],
    ["recipient", "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY"],
    ["amount", null],
  ])("refuses a withdrawal's %s = %j", (field, value) => {
    refused(() => readWithdrawal({ ...WITHDRAWAL, [field]: value }, "row"), `row.${field}`);
  });
});

describe("health", () => {
  it("reads heights given as numbers or digits, and a missing genesis as unknown", () => {
    expect(readHealth({ lastProcessedHeight: 10, targetHeight: "12" }, "m")).toEqual({ lastProcessedHeight: "10", targetHeight: "12", genesisHash: null, deployment: null });
  });

  it("keeps the deployments as one canonical text, whatever their order or form", () => {
    const a = readHealth({ lastProcessedHeight: 1, targetHeight: 1, deployments: { "5": "QmB", "1": "QmA" } }, "m").deployment;
    const b = readHealth({ lastProcessedHeight: 1, targetHeight: 1, deployments: JSON.stringify({ "1": "QmA", "5": "QmB" }) }, "m").deployment;
    expect(a).toBe('[["1","QmA"],["5","QmB"]]');
    expect(b).toBe(a);
    // The twin: another deployment is another text.
    expect(readHealth({ lastProcessedHeight: 1, targetHeight: 1, deployments: { "1": "QmC" } }, "m").deployment).not.toBe(a);
    for (const bad of ["not json", [1], { "1": 5 }]) {
      expect(() => readHealth({ lastProcessedHeight: 1, targetHeight: 1, deployments: bad }, "m")).toThrow();
    }
  });

  it.each([
    ["lastProcessedHeight", null],
    ["targetHeight", -1],
    ["targetHeight", 1.5],
    ["genesisHash", "0x12"],
  ])("refuses %s = %j", (field, value) => {
    refused(() => readHealth({ ...health.data._metadata, [field]: value }, "m"), `m.${field}`);
  });
});

describe.each([["deposit", readDeposit, DEPOSIT], ["withdrawal", readWithdrawal, WITHDRAWAL]] as const)(
  "%s calendar dates", (_kind, read, row) => {
    it.each(["2026-04-31T01:00:00Z", "2026-02-29 23:10:00", "2100-02-29T00:10:00+02:00"])(
      "rejects an impossible local date before applying its offset: %s", timestamp => {
        refused(() => read({ ...row, timestamp }, "record"), "record.timestamp");
      });
    it.each([
      ["2000-02-29T00:10:00.123456+02:00", "2000-02-28T22:10:00.123Z"],
      ["2024-02-29T23:50:00-0130", "2024-03-01T01:20:00Z"],
    ])("preserves a leap day with a UTC date boundary: %s", (timestamp, utc) => {
      expect(read({ ...row, timestamp }, "record")).toMatchObject({ timestamp, timeMs: Date.parse(utc) });
    });
  });
