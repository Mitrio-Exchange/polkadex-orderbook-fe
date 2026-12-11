import { venueMarketId } from "@orderbook/core/utils/orderbookService/venue/mapping";
import type { Order } from "@orderbook/core/utils/orderbookService/types";
import { ExportCsvButton } from "@/components/common/ExportCsvButton";
import { HISTORY as H } from "@/copy/history";
import { ORDER_OPTIONS } from "@/copy/orderOptions";
import { historyHeight as isU64Text } from "@/lib/account/removalHistory";
import { marketId, marketLabel } from "@/lib/trading/marketRef";
import { balanceText } from "@/lib/wallet/exactCapacity";
import { orderFields, orderRecordFields, orderReceiptFields, type CheckedOrder } from "./IndexedOrderList";
import { historyPrice, tradeSide, type IndexRangeRead } from "./TradeCsv";

const headers = [H.recordSource, ...orderRecordFields.map(field => field.label), H.tradePrice, H.orderAmount, H.recordedFill,
  H.orderStatus, H.baseCoin, H.quoteCoin, ...orderReceiptFields.map(field => field.label), H.amountNote];
const rangeHeaders = [H.rangeStart, H.rangeEnd, H.exchangeReadColumn, H.indexReadColumn, H.coverageColumn,
  H.lastPageHeight, H.lastPageTarget, H.lastPageGap, H.withdrawnColumn];
type Cells = Record<string, string | null | undefined>;
type ExportRow = { id: string; tsMs: number } & (
  { source: "index"; order: CheckedOrder } | { source: "exchange"; cells: Cells; marketId: string | null }
);

function exchangeCells(order: Order & { symbol?: string }): Cells {
  return {
    [H.recordSource]: H.exchangeRecord, [H.orderId]: order.orderId, [H.dateColumn]: order.timestamp.toISOString(),
    [H.market]: marketLabel(order.market, order.symbol), [H.side]: tradeSide(order.side),
    [ORDER_OPTIONS.type]: order.type === "LIMIT" ? ORDER_OPTIONS.limit : order.type === "MARKET" ? ORDER_OPTIONS.market : null,
    [H.orderStatus]: order.status, [H.tradePrice]: historyPrice(order), [H.orderAmount]: balanceText(order.quantity),
    [H.recordedFill]: balanceText(order.filledQuantity), [H.baseCoin]: order.market?.baseAsset?.ticker,
    [H.quoteCoin]: order.market?.quoteAsset?.ticker, [H.snapshotEvidence]: H.snapshotUnchecked,
    [H.amountNote]: H.orderAmountsUnknown,
  };
}

export function ReconciledOrderCsv({ recent, indexed, index, exchangeTime, exchangeCoverage }: {
  recent: Order[]; indexed: CheckedOrder[]; index: IndexRangeRead; exchangeTime: string; exchangeCoverage: string;
}) {
  const byId = new Map<string, ExportRow>();
  for (const order of indexed) {
    byId.set(order.id, { source: "index", id: order.id, tsMs: order.tsMs, order });
  }
  let skipped = false;
  for (const order of recent) {
    const id = order.orderId;
    const tsMs = order.timestamp instanceof Date ? order.timestamp.getTime() : NaN;
    if (!isU64Text(id) || !Number.isFinite(tsMs)) {
      skipped = true;
      continue;
    }
    const previous = byId.get(id);
    const market = marketId(order.market);
    if (previous?.source === "index") {
      const indexedOrder = previous.order;
      const wrongMarket = market !== null && venueMarketId(market) !== indexedOrder.market;
      const wrongSide = (order.side === "Bid" || order.side === "Ask") && (order.side === "Bid") !== (indexedOrder.side === "buy");
      const wrongType = (order.type === "LIMIT" || order.type === "MARKET") && order.type.toLowerCase() !== indexedOrder.type;
      if (wrongMarket || wrongSide || wrongType) return <p role="status" className="text-sm text-muted">{H.conflictingOrders}</p>;
      continue;
    }
    const cells = exchangeCells(order);
    if (previous && (previous.marketId !== market || headers.some(header => (previous.cells[header] ?? "") !== (cells[header] ?? "")))) {
      return <p role="status" className="text-sm text-muted">{H.conflictingOrders}</p>;
    }
    byId.set(id, { source: "exchange", id, tsMs, marketId: market, cells });
  }
  if (!byId.size && skipped) return <p role="status" className="text-sm text-muted">{H.skippedOrders}</p>;
  // IDs are canonical decimal u64 strings. At equal times, length then digits give exact numeric order.
  const rows = [...byId.values()].sort((a, b) => b.tsMs - a.tsMs || b.id.length - a.id.length || b.id.localeCompare(a.id));
  const coverage = [exchangeCoverage, H.indexedOrdersComplete, H.sharedOrderSource, skipped ? H.skippedOrders : ""].filter(Boolean).join(" ");
  return <ExportCsvButton rows={rows} headers={[...headers, ...rangeHeaders]} label={H.exportOrderRange} filenameLabel={H.orderRangeFile}
    toRow={row => {
      const cells: Cells = row.source === "exchange" ? row.cells : {
        ...Object.fromEntries(orderFields.map(field => [field.label, field.value(row.order)])),
        [H.recordSource]: H.indexRecord, [H.amountNote]: row.order.receipt ? null : H.orderAmountsUnknown,
      };
      return [...headers.map(header => cells[header]), index.from, index.through, exchangeTime,
        index.checkedAt, coverage, index.height, index.target, index.gap, index.withdrawalNote];
    }} />;
}
