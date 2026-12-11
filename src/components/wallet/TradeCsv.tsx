import { ExportCsvButton } from "@/components/common/ExportCsvButton";
import { HISTORY as H } from "@/copy/history";
import { canonicalAmountText } from "@/lib/amount/amountFormat";
import type { MergedTrade } from "@/lib/indexer/merge";
import type { WalletTradeLeg } from "@/lib/indexer/tradeReceipts";
import { marketLabel } from "@/lib/trading/marketRef";
import { balanceText } from "@/lib/wallet/exactCapacity";
import type { Trade } from "@orderbook/core/utils/orderbookService/types";
import { numberText } from "@orderbook/core/utils/orderbookService/venue/units";

export function historyPrice(row: { priceText?: string | null; price: number }) {
  return row.priceText === undefined ? numberText(row.price) : canonicalAmountText(row.priceText);
}

export function executedAmount(trade: { base_qty?: string; qty: number }) {
  return trade.base_qty === undefined ? numberText(trade.qty) : balanceText(trade.base_qty);
}

export const tradeHeaders = [
  H.tradeId,
  H.dateColumn,
  H.market,
  H.role,
  H.side,
  H.lots,
  H.unitPrice,
  H.quoteUnits,
  H.receivedCoin,
  H.feeUnits,
  H.grossUnits,
  H.netUnits,
  H.snapshot,
  H.block,
  H.snapshotEvidence,
  H.amountNote,
  H.fillNote,
];

type CsvRecord = Record<string, string | null | undefined>;

function indexRecord(leg: WalletTradeLeg): CsvRecord {
  const { fill } = leg;
  const secondLeg = leg.role === "taker" && fill.maker === fill.taker;
  return {
    [H.tradeId]: fill.id, [H.dateColumn]: new Date(fill.tsMs).toISOString(), [H.market]: fill.market,
    [H.role]: leg.role === "maker" ? H.maker : H.taker, [H.side]: leg.side === "sell" ? H.sell : H.buy,
    [H.lots]: secondLeg ? "" : fill.lots, [H.unitPrice]: fill.price, [H.quoteUnits]: secondLeg ? "" : fill.quoteAmount,
    [H.receivedCoin]: leg.coin, [H.feeUnits]: leg.fee, [H.grossUnits]: leg.gross, [H.netUnits]: leg.net,
    [H.snapshot]: fill.snapshotId, [H.block]: fill.blockNumber, [H.snapshotEvidence]: fill.revoked ? H.revoked : H.snapshotUnchecked,
    [H.amountNote]: leg.side === "buy" ? (leg.gross === null ? H.buyTotalsUnknown : H.matchedBuyTotals) : "",
    [H.fillNote]: secondLeg ? H.fillReportedOnce : "",
  };
}

export function tradeCsvCells(leg: WalletTradeLeg) {
  const record = indexRecord(leg);
  return tradeHeaders.map(header => record[header] ?? "");
}

function exchangeRecord(trade: Trade): CsvRecord {
  const role = trade.execution?.role;
  return {
    [H.tradeId]: trade.tradeId, [H.dateColumn]: trade.timestamp.toISOString(), [H.market]: marketLabel(trade.market),
    [H.role]: role === "maker" ? H.maker : role === "taker" ? H.taker : "",
    [H.side]: trade.side === "Bid" ? H.buy : H.sell,
    [H.lots]: trade.execution?.lots, [H.unitPrice]: trade.execution?.price,
    [H.snapshotEvidence]: H.snapshotUnchecked, [H.receivedCoin]: trade.received?.coin,
    [H.tradePrice]: historyPrice(trade), [H.recordedFill]: executedAmount(trade), [H.quoteTotal]: balanceText(trade.quote_qty),
    [H.baseCoin]: trade.market?.baseAsset?.ticker, [H.quoteCoin]: trade.market?.quoteAsset?.ticker,
    [H.beforeFee]: trade.received?.gross, [H.tradeFee]: trade.received?.fee, [H.afterFee]: trade.received?.net,
  };
}

export type IndexRangeRead = {
  from: string; through: string; checkedAt: string; height: string; target: string; gap: string; withdrawalNote: string;
};
export type TradeCsvRange = { index: IndexRangeRead; exchangeTime: string; exchangeCoverage: string };

const recordHeaders = [H.recordSource, ...tradeHeaders, H.tradePrice, H.recordedFill, H.baseCoin, H.quoteTotal,
  H.quoteCoin, H.beforeFee, H.tradeFee, H.afterFee];
const rangeHeaders = [H.rangeStart, H.rangeEnd, H.exchangeReadColumn, H.indexReadColumn, H.coverageColumn,
  H.lastPageHeight, H.lastPageTarget, H.lastPageGap, H.withdrawnColumn];

export function ReconciledTradeCsv({ fills, receipts, range, rejected }: {
  fills: MergedTrade<Trade>[]; receipts: Map<string, WalletTradeLeg[]>; range: TradeCsvRange; rejected: number;
}) {
  // The list and download use the same ordered fills. A self-trade has a row for each wallet receipt.
  const rows = fills.flatMap<Trade | WalletTradeLeg>(fill => fill.source === "gateway" ? [fill.trade] : receipts.get(fill.id)!);
  const { index } = range;
  const coverage = [range.exchangeCoverage, H.indexedTradesComplete, rejected ? H.unmatchedTrades : ""].filter(Boolean).join(" ");
  return <ExportCsvButton rows={rows} headers={[...recordHeaders, ...rangeHeaders]}
    label={H.exportTradeRange} filenameLabel={H.tradeRangeFile}
    toRow={row => {
      const record = "fill" in row ? indexRecord(row) : exchangeRecord(row);
      record[H.recordSource] = "fill" in row ? H.indexRecord : H.exchangeRecord;
      return [...recordHeaders.map(header => record[header]), index.from, index.through, range.exchangeTime,
        index.checkedAt, coverage, index.height, index.target, index.gap, index.withdrawalNote];
    }} />;
}
