import { ExportCsvButton } from "@/components/common/ExportCsvButton";
import { HISTORY as H } from "@/copy/history";
import { canonicalAmountText } from "@/lib/amount/amountFormat";
import { fromAppTrade, type MergedTrade } from "@/lib/indexer/merge";
import type { IndexedTrade } from "@/lib/indexer/types";
import { hasTradeFile, snapshotKey, type SnapshotReads } from "@/lib/indexer/tradeFile";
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
  H.finalizedHeight,
  H.finalizedHash,
];

type CsvRecord = Record<string, string | null | undefined>;

export function buyAmountNote(leg: WalletTradeLeg, unknown: string) {
  switch (leg.buyEvidence) {
    case "file": return H.fileBuyTotals;
    case "excessFee": return H.fileFeeExceedsBuy;
    case "conflict": return H.buyReceiptConflict;
    default: return leg.gross === null ? unknown : H.matchedBuyTotals;
  }
}

// A height and hash identify the observation that supports this label.
export function tradeNetworkRecord(fill: IndexedTrade, reads?: SnapshotReads) {
  const read = reads?.get(snapshotKey(fill));
  const anchor = read?.anchor;
  if (fill.revoked || anchor?.status === "revoked") {
    return { label: H.revoked, anchor: anchor?.status === "revoked" ? anchor : undefined };
  }
  if (read?.pending) return { label: read.pending === "file" ? H.checkingTradeFile : H.checkingSnapshot };
  if (read?.failed) return { label: read.failed === "file" ? H.tradeFileFailed : H.snapshotReadFailed };
  if (!anchor) return { label: H.snapshotUnchecked };
  if (anchor.status === "disputed") return { label: H.snapshotDisputed, anchor };
  if (!hasTradeFile(anchor)) return { label: H.emptySnapshot, anchor };
  if (!read.file) return { label: H.tradeFilePending, anchor };
  return { label: read.file.matchingBaseAmount(fill) === null ? H.tradeFileMismatch : H.tradeFileMatch, anchor };
}

function indexRecord(leg: WalletTradeLeg, reads?: SnapshotReads): CsvRecord {
  const { fill } = leg;
  const evidence = tradeNetworkRecord(fill, reads);
  const secondLeg = leg.role === "taker" && fill.maker === fill.taker;
  return {
    [H.tradeId]: fill.id, [H.dateColumn]: new Date(fill.tsMs).toISOString(), [H.market]: fill.market,
    [H.role]: leg.role === "maker" ? H.maker : H.taker, [H.side]: leg.side === "sell" ? H.sell : H.buy,
    [H.lots]: secondLeg ? "" : fill.lots, [H.unitPrice]: fill.price, [H.quoteUnits]: secondLeg ? "" : fill.quoteAmount,
    [H.receivedCoin]: leg.coin, [H.feeUnits]: leg.fee, [H.grossUnits]: leg.gross, [H.netUnits]: leg.net,
    [H.snapshot]: fill.snapshotId, [H.block]: fill.blockNumber, [H.snapshotEvidence]: evidence.label,
    [H.finalizedHeight]: evidence.anchor?.finalizedHeight, [H.finalizedHash]: evidence.anchor?.finalizedHash,
    [H.amountNote]: leg.side === "buy" ? buyAmountNote(leg, H.buyTotalsUnknown) : "",
    [H.fillNote]: secondLeg ? H.fillReportedOnce : "",
  };
}

export function tradeCsvCells(leg: WalletTradeLeg, reads?: SnapshotReads) {
  const record = indexRecord(leg, reads);
  return tradeHeaders.map(header => record[header] ?? "");
}

export const tradeSide = (side: Trade["side"]) => side === "Bid" ? H.buy : side === "Ask" ? H.sell : null;

function exchangeRecord(trade: Trade & { symbol?: string }): CsvRecord {
  const role = trade.execution?.role;
  return {
    [H.tradeId]: trade.tradeId, [H.dateColumn]: trade.timestamp.toISOString(), [H.market]: marketLabel(trade.market, trade.symbol),
    [H.role]: role === "maker" ? H.maker : role === "taker" ? H.taker : "",
    [H.side]: tradeSide(trade.side),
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

// The index supplies the row for an overlapping ID. For a gateway-only ID, the
// gateway's duplicate receipts must agree before we can count either one.
function conflictingRecentTrades(recent: Trade[], indexed: ReadonlyMap<string, WalletTradeLeg[]>) {
  const seen = new Map<string, Trade>();
  for (const trade of recent) {
    if (indexed.has(trade.tradeId) || !fromAppTrade(trade)) continue;
    const previous = seen.get(trade.tradeId);
    if (previous) {
      const before = exchangeRecord(previous);
      const after = exchangeRecord(trade);
      if (previous.market?.id !== trade.market?.id ||
          recordHeaders.some(header => (before[header] ?? "") !== (after[header] ?? ""))) return true;
    }
    seen.set(trade.tradeId, trade);
  }
  return false;
}

export function ReconciledTradeCsv({ fills, receipts, range, recent, rejected, reads }: {
  reads?: SnapshotReads;
  fills: MergedTrade<Trade>[]; receipts: Map<string, WalletTradeLeg[]>; range: TradeCsvRange; recent: Trade[]; rejected: number;
}) {
  if (conflictingRecentTrades(recent, receipts)) return <p role="status" className="text-sm text-muted">{H.conflictingExchangeTrades}</p>;
  // The list and download use the same ordered fills. A self-trade has a row for each wallet receipt.
  const rows = fills.flatMap<Trade | WalletTradeLeg>(fill => fill.source === "gateway" ? [fill.trade] : receipts.get(fill.id)!);
  const { index } = range;
  const coverage = [range.exchangeCoverage, H.indexedTradesComplete, rejected ? H.unmatchedTrades : "", rejected ? H.skippedTradeRows : ""].filter(Boolean).join(" ");
  return <ExportCsvButton rows={rows} headers={[...recordHeaders, ...rangeHeaders]}
    label={H.exportTradeRange} filenameLabel={H.tradeRangeFile}
    toRow={row => {
      const record = "fill" in row ? indexRecord(row, reads) : exchangeRecord(row);
      record[H.recordSource] = "fill" in row ? H.indexRecord : H.exchangeRecord;
      return [...recordHeaders.map(header => record[header]), index.from, index.through, range.exchangeTime,
        index.checkedAt, coverage, index.height, index.target, index.gap, index.withdrawalNote];
    }} />;
}
