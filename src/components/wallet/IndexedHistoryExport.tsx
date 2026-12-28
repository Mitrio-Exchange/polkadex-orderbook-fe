import { useState, type ComponentType, type ReactNode } from "react";
import { ExportCsvButton } from "@/components/common/ExportCsvButton";
import { HISTORY as H } from "@/copy/history";
import { blocksBehindTarget, isBehind } from "@/lib/indexer/coverage";
import { accountHex } from "@/lib/indexer/account";
import { mergeRows, withRevocations } from "@/lib/indexer/cache";
import type { Market, Trade } from "@orderbook/core/utils/orderbookService/types";
import type { IndexedOrder, RowOf } from "@/lib/indexer/types";
import { walletTradeLegs, type WalletTradeLeg } from "@/lib/indexer/tradeReceipts";
import { venueConfig } from "@/config/venue";
import { useLagTime } from "@orderbook/core/hooks/useLagTime";
import { useOrderbookService } from "@orderbook/core/providers/public/orderbookServiceProvider/useOrderbookService";
import { snapshotKey, type SnapshotReads } from "@/lib/indexer/tradeFile";
import { IndexedTradeList, TradeSnapshotReads, type TradeSnapshotScope } from "./IndexedTradeList";
import { tradeHeaders, tradeCsvCells, type IndexRangeRead } from "./TradeCsv";
import { WalletSnapshotOrders } from "./WalletSnapshotOrders";
import { WalletSnapshotTrades } from "./WalletSnapshotTrades";
import { LastRead } from "./HistoryLastRead";
import { checkedOrder, IndexedOrderList, orderFields, type CheckedOrder } from "./IndexedOrderList";
import { Button } from "@/ui";
import { useIndexedHistoryPages, useSnapshotWithdrawals } from "./collectedSends";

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
  return mergeRows("orders", [], orders).reverse();
}

export type IndexedHistoryRange = { url?: string; genesis: string; account: string; from: Date; through: Date };
type RangeKind = "orders" | "trades";
type RangeFormat<K extends RangeKind, R> = {
  kind: K; headers: string[]; read: string; save: string; file: string; note: (rows: R[]) => string | null;
  unlisted?: (rows: R[]) => boolean;
  complete: string; empty: string; conflict: string; partial: string;
  count: (n: number) => string;
  format: (rows: RowOf[K][], account: string, withdrawn: ReadonlySet<string>, recent?: Trade[], reads?: SnapshotReads, markets?: readonly Market[]) => R[] | null;
  cells: (row: R, reads?: SnapshotReads) => string[];
  List: ComponentType<{ rows: R[]; snapshotScope?: TradeSnapshotScope }>;
};

const orders: RangeFormat<"orders", CheckedOrder> = {
  kind: "orders",
  headers: [...orderFields.map(field => field.label), H.amountNote],
  cells: row => [...orderFields.map(field => field.value(row) ?? ""), row.receipt ? "" : H.orderAmountsUnknown],
  List: IndexedOrderList,
  read: H.readIndexedOrders, save: H.exportIndexedOrders, file: H.indexedOrderFile, note: rows => rows.some(row => !row.receipt) ? H.orderAmountsUnknown : null,
  complete: H.indexedOrdersComplete, empty: H.indexedOrdersEmpty, conflict: H.indexedOrdersConflict,
  partial: H.indexedOrdersPartial, count: H.indexedOrderCount,
  format: (rows, _account, withdrawn, _recent, reads) => {
    const latest = orderRows(rows);
    return latest && withRevocations("orders", latest, withdrawn).map(row => checkedOrder(row, reads?.get(snapshotKey(row))));
  },
};
const trades: RangeFormat<"trades", WalletTradeLeg> = {
  cells: tradeCsvCells, List: IndexedTradeList,
  unlisted: rows => rows.some(leg => !leg.listed),
  note: rows => {
    const buys = rows.filter(leg => leg.side === "buy");
    if (!buys.some(leg => leg.gross === null)) return null;
    if (buys.every(leg => leg.gross === null)) return H.buyCsvNote;
    return buys.some(leg => leg.buyEvidence === "conflict" || leg.buyEvidence === "excessFee")
      ? H.conflictingBuyCsvNote : H.unmatchedBuyCsvNote;
  },
  kind: "trades", headers: tradeHeaders, read: H.readIndexedTrades, save: H.exportIndexedTrades, file: H.indexedFile,
  complete: H.indexedTradesComplete, empty: H.indexedTradesEmpty,
  conflict: H.indexedTradesConflict, partial: H.indexedTradesPartial, count: H.indexedTradeCount,
  format: (rows, account, withdrawn, recent, reads, markets) => walletTradeLegs(withRevocations("trades", rows, withdrawn), account, recent, reads, markets),
};

type HistoryRenderer<R> = (rows: R[] | null, indexRead: IndexRangeRead | null, snapshotScope?: TradeSnapshotScope) => ReactNode;
type ExchangeRead = {
  hasRows?: boolean; checkedAt?: number; coverage?: string;
  observedDates?: { earliest: string; latest: string } | null;
};
type HistorySources = IndexedHistoryRange & { exchange?: ExchangeRead };

const emptyRangeHeaders = [H.historyList, H.archiveWallet, H.networkGenesis, H.rangeStart, H.rangeEnd, H.matchingRecords,
  H.exchangeReadColumn, H.earliestRead, H.latestRead, H.indexReadColumn, H.lastPageHeight, H.lastPageTarget, H.lastPageGap, H.coverageColumn];

function EmptyRangeDetails({ view, account, genesis, from, through, index, indexGap, exchange }: HistorySources & {
  view: RangeKind; index?: IndexRangeRead; indexGap?: string;
}) {
  if (!(from.getTime() <= through.getTime())) return null;
  if (index && exchange?.hasRows) return null;
  if (index && !index.checkedAt) return <p className="text-xs text-muted">{H.missingRangeTime}</p>;
  if (index && !index.height) return null;
  const time = exchange?.checkedAt;
  if (!index && (!indexGap || exchange?.hasRows !== false || time === undefined)) return null;
  const list = view === "orders" ? H.orderList : H.tradeList;
  const observed = time === undefined ? null : exchange?.observedDates;
  const scope = [index && time === undefined && H.indexOnly, exchange?.coverage].filter(Boolean).join(" ");
  const skipped = view === "orders" ? H.skippedRecentOrders : H.skippedRecentTrades;
  const coverage = index
    ? [view === "orders" ? H.indexedOrdersComplete : H.indexedTradesComplete, scope].join(" ")
    : [scope, skipped, indexGap, H.fullUnknown].join(" ");
  const row = [list, account, genesis, from.toISOString(), through.toISOString(), index ? 0 : "",
    time === undefined ? "" : new Date(time).toISOString(), observed?.earliest, observed?.latest,
    index?.checkedAt, index?.height, index?.target, index?.gap, coverage];
  return <>
    {index && time === undefined && <p className="text-xs text-muted">{scope}</p>}
    {!index && <div className="text-xs text-muted"><p>{skipped}</p><p>{H.fullUnknown}</p></div>}
    <ExportCsvButton rows={[row]} label={index ? H.saveRangeDetails : H.saveRecentDetails} filenameLabel={list}
      headers={index ? emptyRangeHeaders : [...emptyRangeHeaders, H.recentMatches]}
      toRow={cells => index ? cells : [...cells, 0]} />
  </>;
}

type ExportProps<K extends RangeKind, R> = HistorySources & {
  view: RangeFormat<K, R>;
  renderHistory?: HistoryRenderer<R>;
  renderDownload?: (rows: R[], index: IndexRangeRead) => ReactNode;
  recent?: Trade[];
  renderFile?: (scope: TradeSnapshotScope, rows: R[] | null, wallet: string, withdrawn: ReadonlySet<string>, indexRead: IndexRangeRead | null) => ReactNode;
};

function RangeExport<K extends RangeKind, R>(props: ExportProps<K, R>) {
  const { url, genesis, account, from, through, view } = props;
  const { list, readRange, reading, stopRange, paused, sourceChanged } =
    useIndexedHistoryPages(view.kind, url ?? "", genesis, account, from.getTime(), through.getTime());
  const { markets } = useOrderbookService();
  const lagTime = useLagTime();
  const [orderReadVersion, setOrderReadVersion] = useState(0);
  function startRange() {
    if (view.kind === "orders") setOrderReadVersion(previous => previous + 1);
    void readRange(complete);
  }
  const complete = list.isSuccess && !list.hasNextPage && !list.isFetching;
  const records = complete ? list.data.pages.flatMap(page => page.rows) : [];
  const key = accountHex(account);
  const pages = list.data?.pages;
  const lastPage = pages?.[pages.length - 1];
  const readAt = lastPage?.readAt;
  const source = lastPage?.source;
  const shared = useSnapshotWithdrawals(url ?? "", genesis, source);
  const { network: { withdrawn: withdrawals }, chainWithdrawalsKey } = shared;
  const network = key.ok && venueConfig.ok ? shared.network : undefined;
  const withdrawalNote = records.length ? (lastPage?.withdrawalsChecked ? H.withdrawnChecked : H.withdrawnGap) : "";
  function content(snapshotScope?: TradeSnapshotScope) {
    const rows = key.ok && complete ? view.format(records, key.hex, withdrawals, props.recent, snapshotScope?.reads, markets) : null;
    const List = view.List;
    const note = rows?.length ? view.note(rows) : null;
    const count = view.kind === "trades" ? records.length : rows?.length ?? 0;
    const gap = source ? blocksBehindTarget(source) : null;
    const checkedAt = readAt === undefined ? "" : new Date(readAt).toISOString();
    const behind = gap !== null && isBehind(gap);
    const covered = behind ? H.indexCatchingUp : view.complete;
    const indexRead = complete && rows ? {
      from: from.toISOString(), through: through.toISOString(), checkedAt,
      height: source?.lastProcessedHeight ?? "", target: source?.targetHeight ?? "",
      gap: gap?.toString() ?? "", withdrawalNote, covered,
    } : null;
    const status = sourceChanged ? H.collectionSourceChanged : list.isError ? H.depositPagesFailed
      : complete ? (rows === null ? view.conflict : count ? view.count(count) : view.empty)
      : paused ? H.depositRangePaused : list.hasNextPage ? view.partial : null;
    return <>
      {status && <p role="status" className="text-sm text-muted">{status}</p>}
      {key.ok && <EmptyRangeDetails view={view.kind} account={account} genesis={genesis} from={from} through={through}
        exchange={props.exchange} index={indexRead && records.length === 0 && !behind ? indexRead : undefined}
        indexGap={!url ? H.indexNotRead : list.isError && !list.isFetching ? H.indexReadFailed : undefined} />}
      {indexRead && rows && <>
        <p className="text-xs text-muted">{covered}</p>
        {readAt !== undefined && <LastRead checkedAt={readAt} label={H.indexedLastRead} />}
        <p className="text-xs text-muted">{gap === null ? H.sourceUnknown : gap === 0n ? H.lastPageAtTarget : H.lastPageBehind(gap, lagTime(gap))}</p>
        {withdrawalNote && <p className="text-xs text-muted">{withdrawalNote}</p>}
        {note && <p className="text-xs text-muted">{note}</p>}
        {view.unlisted?.(rows) && <p className="text-xs text-muted">{H.marketUnlisted}</p>}
        {props.renderDownload?.(rows, indexRead)}
        <ExportCsvButton rows={rows} headers={[...view.headers, H.rangeStart, H.rangeEnd, H.lastReadColumn, H.coverageColumn, H.lastPageHeight, H.lastPageTarget, H.lastPageGap, H.withdrawnColumn]}
          label={view.save} filenameLabel={view.file}
          toRow={row => [...view.cells(row, snapshotScope?.reads), indexRead.from, indexRead.through, indexRead.checkedAt, covered,
            indexRead.height, indexRead.target, indexRead.gap, indexRead.withdrawalNote]} />
      </>}
      {props.renderHistory ? props.renderHistory(rows, indexRead, snapshotScope) : rows && <List rows={rows} snapshotScope={snapshotScope} />}
      {key.ok && snapshotScope && props.renderFile?.(snapshotScope, rows, key.hex, withdrawals, indexRead)}
    </>;
  }
  return <div className="border-t border-border px-4 py-3">
    {url && <Button size="sm" variant="secondary" onClick={reading ? stopRange : startRange}>
      {reading ? H.stopReading : view.read}
    </Button>}
    <TradeSnapshotReads network={network} key={JSON.stringify([url, genesis, account, from.getTime(), through.getTime(),
      ...chainWithdrawalsKey, view.kind === "orders" ? orderReadVersion : [source?.deployment, complete, readAt]])}>{content}</TradeSnapshotReads>
  </div>;
}

export function IndexedOrderExport(props: HistorySources & { renderDownload?: ExportProps<"orders", CheckedOrder>["renderDownload"] }) {
  return <RangeExport {...props} view={orders} renderFile={(scope, rows, account, withdrawn, indexRead) =>
    <WalletSnapshotOrders genesis={props.genesis} scope={scope} account={account} from={props.from} through={props.through}
      indexRead={indexRead} indexed={rows} withdrawn={withdrawn} />} />;
}
export function IndexedTradeExport(props: HistorySources & {
  recent?: Trade[]; renderHistory?: HistoryRenderer<WalletTradeLeg>;
}) {
  return <RangeExport {...props} view={trades} renderFile={(scope, rows, account, withdrawn, indexRead) =>
    <WalletSnapshotTrades genesis={props.genesis} scope={scope} account={account} from={props.from} through={props.through}
      indexRead={indexRead} indexed={rows?.map(leg => leg.fill) ?? null} withdrawn={withdrawn} />} />;
}
