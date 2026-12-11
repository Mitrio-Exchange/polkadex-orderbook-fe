import { ExportCsvButton } from "@/components/common/ExportCsvButton";
import { HISTORY as H } from "@/copy/history";
import { blocksBehindTarget } from "@/lib/indexer/coverage";
import { accountHex } from "@/lib/indexer/account";
import { ORDER_OPTIONS } from "@/copy/orderOptions";
import { mergeRows } from "@/lib/indexer/cache";
import type { IndexedOrder, IndexedTrade, RowOf } from "@/lib/indexer/types";
import { Button } from "@/ui";
import { useIndexedHistoryPages } from "./collectedSends";

const tradeHeaders = [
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

function tradeLegs(fills: IndexedTrade[], account: string) {
  const ids = new Set<string>();
  const rows: string[][] = [];
  for (const fill of fills) {
    if (ids.has(fill.id)) return null;
    ids.add(fill.id);
    const [base, quote] = fill.market.split("_");
    for (const role of ["maker", "taker"] as const) {
      if (fill[role] !== account) continue;
      const maker = role === "maker";
      const secondLeg = !maker && fill.maker === account;
      const selling = maker === (fill.makerSide === "sell");
      const fee = maker ? fill.makerFee : fill.takerFee;
      if (selling && BigInt(fee) > BigInt(fill.quoteAmount)) return null;
      rows.push([fill.id, new Date(fill.tsMs).toISOString(), fill.market, maker ? H.maker : H.taker,
        selling ? H.sell : H.buy, secondLeg ? "" : fill.lots, fill.price, secondLeg ? "" : fill.quoteAmount,
        selling ? quote : base, fee,
        selling ? fill.quoteAmount : "", selling ? String(BigInt(fill.quoteAmount) - BigInt(fee)) : "",
        fill.snapshotId, fill.blockNumber, fill.revoked ? H.revoked : H.snapshotUnchecked, selling ? "" : H.buyTotalsUnknown,
        secondLeg ? H.fillReportedOnce : ""]);
    }
  }
  return rows;
}

// One immutable set of order terms per ID. An exact repeat of the same
// snapshot is harmless, but different outcomes from that snapshot are ambiguous.
function orderRows(orders: IndexedOrder[]) {
  const lastSeen = new Map<string, IndexedOrder>();
  for (const row of orders) {
    const before = lastSeen.get(row.id);
    if (before) {
      if (before.market !== row.market || before.side !== row.side ||
          before.price !== row.price || before.lots !== row.lots) return null;
      if (before.snapshotId === row.snapshotId && (before.tsMs !== row.tsMs || before.filledLots !== row.filledLots ||
          before.outcome !== row.outcome || before.reason !== row.reason || before.revoked !== row.revoked)) return null;
    }
    lastSeen.set(row.id, row);
  }
  return mergeRows("orders", [], orders).reverse().map(row => [
    row.id, new Date(row.tsMs).toISOString(), row.market, row.side === "buy" ? H.buy : H.sell,
    ORDER_OPTIONS[row.type], row.price ?? "", row.lots, row.filledLots, H.outcomes[row.outcome],
    row.reason ?? "", row.snapshotId, row.revoked ? H.revoked : H.snapshotUnchecked, "", "", "", H.orderAmountsUnknown,
  ]);
}

type RangeProps = { url: string; genesis: string; account: string; from: Date; through: Date };
type RangeKind = "orders" | "trades";
type RangeFormat<K extends RangeKind> = {
  kind: K; headers: string[]; read: string; save: string; file: string; note: string;
  complete: string; empty: string; conflict: string; partial: string;
  count: (n: number) => string;
  format: (rows: RowOf[K][], account: string) => string[][] | null;
};

const orders: RangeFormat<"orders"> = {
  kind: "orders",
  headers: [
    H.orderId,
    H.dateColumn,
    H.market,
    H.side,
    ORDER_OPTIONS.type,
    H.unitPrice,
    H.lots,
    H.filledLots,
    H.recordedOutcome,
    H.orderReason,
    H.snapshot,
    H.snapshotEvidence,
    H.feeUnits,
    H.grossUnits,
    H.netUnits,
    H.amountNote,
  ],
  read: H.readIndexedOrders, save: H.exportIndexedOrders, file: H.indexedOrderFile, note: H.orderAmountsUnknown,
  complete: H.indexedOrdersComplete, empty: H.indexedOrdersEmpty, conflict: H.indexedOrdersConflict,
  partial: H.indexedOrdersPartial, count: H.indexedOrderCount, format: orderRows,
};
const trades: RangeFormat<"trades"> = {
  kind: "trades", headers: tradeHeaders, read: H.readIndexedTrades, save: H.exportIndexedTrades, file: H.indexedFile,
  note: H.buyTotalsUnknown, complete: H.indexedTradesComplete, empty: H.indexedTradesEmpty,
  conflict: H.indexedTradesConflict, partial: H.indexedTradesPartial, count: H.indexedTradeCount, format: tradeLegs,
};

type ExportProps<K extends RangeKind> = RangeProps & { view: RangeFormat<K> };

function RangeExport<K extends RangeKind>(props: ExportProps<K>) {
  const { url, genesis, account, from, through, view } = props;
  const { list, readRange, reading, stopRange, paused, sourceChanged } =
    useIndexedHistoryPages(view.kind, url, genesis, account, from.getTime(), through.getTime());
  const complete = list.isSuccess && !list.hasNextPage && !list.isFetching;
  const records = complete ? list.data.pages.flatMap(page => page.rows) : [];
  const key = accountHex(account);
  const rows = key.ok && complete ? view.format(records, key.hex) : null;
  const count = view.kind === "trades" ? records.length : rows?.length ?? 0;
  const pages = list.data?.pages;
  const source = pages?.[pages.length - 1]?.source;
  const gap = source ? blocksBehindTarget(source) : null;
  const checkedAt = list.dataUpdatedAt ? new Date(list.dataUpdatedAt).toISOString() : "";
  const status = sourceChanged ? H.collectionSourceChanged : list.isError ? H.depositPagesFailed
    : complete ? (rows === null ? view.conflict : count ? view.count(count) : view.empty)
    : paused ? H.depositRangePaused : list.hasNextPage ? view.partial : null;
  return <div className="border-t border-border px-4 py-3">
    <Button size="sm" variant="secondary" onClick={reading ? stopRange : () => void readRange(complete)}>
      {reading ? H.stopReading : view.read}
    </Button>
    {status && <p role="status" className="text-sm text-muted">{status}</p>}
    {complete && rows && <>
      <p className="text-xs text-muted">{view.complete} {H.lastReadColumn} {checkedAt}</p>
      <p className="text-xs text-muted">{gap === null ? H.sourceUnknown : gap === 0n ? H.lastPageAtTarget : H.lastPageBehind(gap)}</p>
      {rows.length > 0 && <p className="text-xs text-muted">{view.note}</p>}
      <ExportCsvButton rows={rows} headers={[...view.headers, H.rangeStart, H.rangeEnd, H.lastReadColumn, H.coverageColumn, H.lastPageHeight, H.lastPageTarget, H.lastPageGap]}
        label={view.save} filenameLabel={view.file}
        toRow={row => [...row, from.toISOString(), through.toISOString(), checkedAt, view.complete,
          source?.lastProcessedHeight ?? "", source?.targetHeight ?? "", gap?.toString() ?? ""]} />
    </>}
  </div>;
}

export function IndexedOrderExport(props: RangeProps) { return <RangeExport {...props} view={orders} />; }
export function IndexedTradeExport(props: RangeProps) { return <RangeExport {...props} view={trades} />; }
