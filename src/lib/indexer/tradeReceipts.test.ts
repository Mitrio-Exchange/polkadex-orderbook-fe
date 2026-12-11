import { readTrade } from "./rows";
import fixture from "./fixtures/myTrades.page1.json";
import { walletTradeLegs } from "./tradeReceipts";
import type { Trade } from "@orderbook/core/utils/orderbookService/types";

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
