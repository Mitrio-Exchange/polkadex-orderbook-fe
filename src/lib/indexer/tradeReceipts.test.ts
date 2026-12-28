import { readTrade } from "./rows";
import fixture from "./fixtures/myTrades.page1.json";
import { snapshotKey, type SnapshotRead } from "./tradeFile";
import { listedMarket, walletTradeLegs } from "./tradeReceipts";
import type { Market, Trade } from "@orderbook/core/utils/orderbookService/types";

const fill = readTrade(fixture.data.venueTrades.nodes[0], "trade");
const base = { id: "native", name: "Unit", ticker: "UNIT", decimal: 12 };
const quote = { id: "local:1", name: "Quote", ticker: "Q", decimal: 6 };
const receipt = { coin: "UNIT", gross: "2", fee: "0.04", net: "1.96" };
const market = { id: "native-local:1", name: "UNIT/Q", baseAsset: base, quoteAsset: quote };
const trade: Trade = { tradeId: fill.id, timestamp: new Date(fill.tsMs), market, side: "Bid",
  base_qty: "2", quote_qty: "100", received: receipt, isReverted: false,
  price: 50, fee: 0.04, qty: 2 };

const legs = (recent: Trade[], record = fill, account = record.taker) =>
  walletTradeLegs([record], account, recent)!;
const unknown = { gross: null, net: null };
const known = { gross: "2000000000000", net: "1960000000000" };

it("matches taker and maker buys using the correct received coin and wallet fee, including a zero net", () => {
  expect(legs([trade])[0]).toMatchObject(known);
  const makerBuy = { ...fill, makerSide: "buy" as const, makerFee: "2000000000000" };
  const allFee = { ...trade, received: { ...receipt, fee: "2", net: "0" } };
  expect(legs([allFee], makerBuy, makerBuy.maker)[0]).toMatchObject({ role: "maker", gross: known.gross, net: "0" });
});

const mismatches: [string, Partial<Trade>][] = [
  ["trade ID", { tradeId: "101:97:100" }],
  ["timestamp", { timestamp: new Date(fill.tsMs + 1) }],
  ["wallet side", { side: "Ask" }],
  ["market ID", { market: { ...market, id: "native-local:2" } }],
  ["base coin ID", { market: { ...market, baseAsset: { ...base, id: "local:7" } } }],
  ["quote coin ID", { market: { ...market, quoteAsset: { ...quote, id: "local:7" } } }],
  ["received coin", { received: { ...receipt, coin: "Q" } }],
  ["missing receipt", { received: undefined }],
  ["missing net", { received: { ...receipt, net: null } }],
  ["gross and executed base", { base_qty: "3" }],
  ["quote sum", { quote_qty: "99" }],
  ["wallet fee", { received: { ...receipt, fee: "0.03", net: "1.97" } }],
  ["receipt arithmetic", { received: { ...receipt, net: "1.95" } }],
  ["reverted exchange fill", { isReverted: true }],
  ["fraction of one base unit", { received: { ...receipt, net: "1.9600000000001" } }],
  ["unreadable base precision", { market: { ...market, baseAsset: { ...base, decimal: -1 } } }],
];
it.each(mismatches)("withholds a receipt with a mismatched %s", (_field, change) => {
  expect(legs([trade])[0]).toMatchObject(known);
  expect(legs([{ ...trade, ...change }])[0]).toMatchObject(unknown);
});

it("refuses ambiguous repeats and self-trade buys while preserving the separate indexed sell proceeds", () => {
  expect(legs([trade])[0]).toMatchObject(known);
  expect(legs([trade, { ...trade, received: undefined }, trade])[0]).toMatchObject(unknown);
  const self = { ...fill, maker: fill.taker };
  const [sold, bought] = legs([trade], self);
  expect(sold).toMatchObject({ side: "sell", gross: fill.quoteAmount });
  expect(bought).toMatchObject(unknown);
});


it("accepts equivalent repeated receipts and refuses conflicting repeats in either order", () => {
  const copy = { ...trade, received: { ...receipt, gross: "2.000", net: "1.9600" } };
  expect(legs([trade, copy])[0]).toMatchObject(known);
  const other = { ...trade, base_qty: "3", received: { ...receipt, gross: "3", net: "2.96" } };
  for (const repeats of [[trade, other], [other, trade], [trade, other, trade]]) {
    expect(legs(repeats)[0]).toMatchObject(unknown);
  }
});

it("requires the same readable timestamp that the combined list uses", () => {
  const broken = { ...trade, timestamp: { getTime: fill.tsMs } as unknown as Date };
  expect(legs([broken])[0]).toMatchObject(unknown);
});

function checkedBuy(baseAmount: string | null, record = fill, recent: Trade[] = [], change: Partial<SnapshotRead> = {}) {
  const anchor = { snapshotId: record.snapshotId, blockNumber: record.blockNumber, outcomesRoot: "0x" + "11".repeat(32),
    governance: false as const, status: "accepted" as const, finalizedHeight: "6000", finalizedHash: "0x" + "22".repeat(32) };
  const reads = new Map([[snapshotKey(record), { anchor, file: { matchingBaseAmount: () => baseAmount }, ...change }]]);
  return walletTradeLegs([record], record.taker, recent, reads)!;
}

it("subtracts only the buyer's fee from an exact archive amount on a self-trade", () => {
  const max = "340282366920938463463374607431768211455";
  const both = { ...fill, maker: fill.taker, makerSide: "buy" as const, makerFee: "3", takerFee: "4" };
  const [buy, sell] = checkedBuy(max, both);
  expect(buy).toMatchObject({ role: "maker", side: "buy", fee: "3", coin: "native", gross: max,
    net: "340282366920938463463374607431768211452", buyEvidence: "file" });
  expect(sell).toMatchObject({ role: "taker", side: "sell", fee: "4", gross: fill.quoteAmount, net: String(BigInt(fill.quoteAmount) - 4n) });
  expect(sell.buyEvidence).toBeUndefined();
});

it("retains exact zero net and rejects a file fee above the available base", () => {
  expect(checkedBuy(fill.takerFee)[0]).toMatchObject({ gross: fill.takerFee, net: "0", buyEvidence: "file" });
  expect(checkedBuy("0", { ...fill, takerFee: "0" })[0]).toMatchObject({ gross: "0", net: "0", buyEvidence: "file" });
  expect(checkedBuy("1", fill, [trade])[0]).toMatchObject({ ...unknown, buyEvidence: "excessFee" });
});

it("keeps conflicting archive and exchange receipts unresolved and accepts agreeing sources", () => {
  expect(checkedBuy("3000000000000", fill, [trade])[0]).toMatchObject({ ...unknown, buyEvidence: "conflict" });
  expect(checkedBuy(known.gross, fill, [trade])[0]).toMatchObject({ ...known, buyEvidence: "file" });
});

it("withholds file proceeds when inclusion or the finalized observation is missing or withdrawn", () => {
  expect(checkedBuy(null)[0]).toMatchObject(unknown);
  expect(checkedBuy(known.gross, fill, [], { anchor: undefined })[0]).toMatchObject(unknown);
  expect(checkedBuy(known.gross, { ...fill, revoked: true })[0]).toMatchObject(unknown);
  expect(checkedBuy(null, fill, [trade])[0]).toMatchObject(known);
});

it("keeps a valid disagreement visible alongside incomplete or repeated exchange receipts in either order", () => {
  const other = { ...trade, base_qty: "3", received: { ...receipt, gross: "3", net: "2.96" } };
  const incomplete = { ...trade, received: undefined };
  for (const candidates of [[trade, other], [other, trade], [incomplete, other], [other, incomplete, other]]) {
    expect(checkedBuy(known.gross, fill, candidates)[0]).toMatchObject({ ...unknown, buyEvidence: "conflict" });
  }
  expect(checkedBuy(known.gross, fill, [incomplete, trade])[0]).toMatchObject({ ...known, buyEvidence: "file" });
});

describe("the coins and the lot size of a listed market", () => {
  const orderTerms = { lot: "100000000000", tick: "1", minNotional: "1" };
  const listed = { ...market, orderTerms } as unknown as Market;
  const read = (markets: Market[], recent: Trade[] = [], record = fill) => walletTradeLegs([record], record.taker, recent, undefined, markets)![0];
  it("names the coins and works out a buy from the lots", () => {
    // 40 lots of 0.1, less the fee of 0.04.
    expect(read([listed])).toMatchObject({ gross: "4000000000000", net: "3960000000000", baseUnits: "4000000000000", fromLots: true,
      listed: { id: market.id, name: "UNIT/Q", base, quote, terms: { lot: 100000000000n, tick: 1n } } });
  });
  it("trusts the receipt of the exchange before the lot size, for the size as well", () => {
    const leg = read([listed], [trade]);
    expect(leg).toMatchObject({ ...known, baseUnits: known.gross }); expect(leg.buyEvidence).toBeUndefined();
  });
  it("takes the size of a sell from the exchange, else from the lots", () => {
    const sell = (recent: Trade[], markets = [listed]) => walletTradeLegs([fill], fill.maker, recent, undefined, markets)![0];
    const sold = { ...trade, side: "Ask" as const, received: { coin: "Q", gross: "100", fee: "0.1", net: "99.9" } };
    expect(sell([sold])).toMatchObject({ side: "sell", baseUnits: known.gross }); expect(sell([sold]).fromLots).toBeUndefined();
    expect(sell([sold], [])).toMatchObject({ baseUnits: known.gross });
    expect(sell([])).toMatchObject({ baseUnits: "4000000000000", fromLots: true });
    // Two receipts that disagree, or one that does not fit, leave the size unknown.
    for (const recent of [[sold, { ...sold, base_qty: "3" }], [{ ...sold, quote_qty: "99" }], [{ ...sold, base_qty: undefined }]]) {
      expect(sell(recent).baseUnits).toBeNull(); expect(sell(recent).fromLots).toBeUndefined();
    }
  });
  it("leaves the size of a sale open when the checked file and the exchange disagree", () => {
    const sold = { ...trade, side: "Ask" as const, received: { coin: "Q", gross: "100", fee: "0.1", net: "99.9" } };
    const size = (baseAmount: string, recent: Trade[]) => {
      const anchor = { snapshotId: fill.snapshotId, blockNumber: fill.blockNumber, outcomesRoot: "0x" + "11".repeat(32), governance: false, status: "accepted" };
      const reads = new Map([[snapshotKey(fill), { anchor, file: { matchingBaseAmount: () => baseAmount } } as unknown as SnapshotRead]]);
      return walletTradeLegs([fill], fill.maker, recent, reads, [listed])![0].baseUnits;
    };
    expect(size(known.gross, [sold])).toBe(known.gross); expect(size(known.gross, [])).toBe(known.gross);
    expect(size("3", [sold])).toBeNull();
    // A receipt that does not fit says nothing about the file.
    expect(size(known.gross, [{ ...sold, quote_qty: "99" }])).toBe(known.gross);
  });
  it("does not use the lot size when a receipt or a check speaks against the trade", () => {
    const lots = { ...unknown, baseUnits: null };
    expect(read([listed], [{ ...trade, base_qty: "3" }])).toMatchObject(lots);
    expect(read([listed], [trade, { ...trade, base_qty: "3", received: { ...receipt, gross: "3", net: "2.96" } }])).toMatchObject(lots);
    expect(read([listed], [], { ...fill, revoked: true })).toMatchObject(lots);
    for (const status of ["disputed", "revoked", "accepted"]) {
      const reads = new Map([[snapshotKey(fill), { anchor: { status } } as unknown as SnapshotRead]]);
      expect(walletTradeLegs([fill], fill.taker, [], reads, [listed])![0], status).toMatchObject(lots);
    }
  });
  it("gives no total when the fee is more than the lots", () => {
    expect(read([listed], [], { ...fill, takerFee: "4000000000001" })).toMatchObject(unknown);
  });
  it("uses no market that is listed twice, has other coins or has no lot size", () => {
    expect(listedMarket([listed, listed], fill.market)).toBeUndefined();
    expect(listedMarket([{ ...listed, baseAsset: { ...base, id: "local:7" } } as Market], fill.market)).toBeUndefined();
    expect(listedMarket([], fill.market)).toBeUndefined();
    for (const lot of ["0", "", "1.5", "-1"]) expect(listedMarket([{ ...listed, orderTerms: { ...orderTerms, lot } } as Market], fill.market)).toMatchObject({ name: "UNIT/Q", terms: undefined });
    expect(read([{ ...listed, orderTerms: undefined } as Market])).toMatchObject({ ...unknown, listed: { base } });
  });
});
