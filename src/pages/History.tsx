import { TransferRangeDetails, transferPageCells, type TransferReportScope } from "@/components/wallet/TransferRangeDetails";
import { TERMINAL } from "@/copy/terminal";
import { RecentTransferDetails, transferPageHeaders } from "@/components/wallet/RecentTransferDetails";
import { LastRead } from "@/components/wallet/HistoryLastRead";
import { TransferRecordLink } from "@/components/wallet/TransferRecordLink";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { indexerSetting } from "@/config/indexer";
import { venueConfig } from "@/config/venue";
import { createIndexerClient } from "@/lib/indexer/client";
import type { IndexerHealth } from "@/lib/indexer/types";
import { accountHex } from "@/lib/indexer/account";
import { blocksBehindTarget, isBehind } from "@/lib/indexer/coverage";
import { HISTORY } from "@/copy/history";
import { endOfDay, format, parseISO } from "date-fns";
import { useProfile } from "@orderbook/core/providers/user/profile";
import { useSessionProvider } from "@orderbook/core/providers/user/sessionProvider";
import { useEffect, useRef, useState, type Ref, type ReactElement } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { SIMPLE_TRADE as T } from "@/copy/simpleTrade";
import { WAITING_TRADES } from "@/copy/waitingTrades";
import { displayHistoryDecimal, historyPrice, remainingAmount, tradeSide } from "@/lib/trading/orderDetails";
import type { Market, Order, Trade, Transaction } from "@orderbook/core/utils/orderbookService/types";
import {
  useOpenOrders,
  useOrderHistory,
  useTradeHistory,
  useTransactions,
} from "@orderbook/core/hooks";
import { useLagTime } from "@orderbook/core/hooks/useLagTime";
import { DEFAULT_BATCH_LIMIT, QUERY_KEYS } from "@orderbook/core/constants";

import { Page, PageTitle, ConnectGate } from "./_shared";
import { TERMS } from "@/copy/terms";
import { Button, Card } from "@/ui";
import { ReconciledOrderCsv } from "@/components/wallet/OrderCsv";
import { executedAmount, type IndexRangeRead } from "@/components/wallet/TradeCsv";
import { depositHash } from "@/lib/wallet/depositHistory";
import { balanceText } from "@/lib/wallet/exactCapacity";
import { amountText } from "@/lib/trade/display";
import { numberText } from "@orderbook/core/utils/orderbookService/venue/units";
import { UNKNOWN_FIGURE } from "@/lib/trading/tickerDisplay";
import { stepped } from "@/lib/format";
import { ListState } from "@/components/common/ListState";
import { resolveListState, type ListStateInput } from "@/lib/lists/listState";
import { useIsConnected } from "@/lib/account/useIsConnected";
import { CancelOrderButton } from "@/components/trading/CancelOrderButton";
import { marketId, marketLabel } from "@/lib/trading/marketRef";
import { useOrderbookService } from "@orderbook/core/providers/public/orderbookServiceProvider/useOrderbookService";
import { useIndexedDeposits } from "@/components/wallet/indexedDeposits";
import type { VenueConfig } from "@/venue/config";
import { mergeCollectedSends, stillUncollected, useIndexedHistoryPages } from "@/components/wallet/collectedSends";
import { CollectionDetails, CollectionRecord, hasSendReference, transferDate, useCheckedSends, type CheckedSend } from "@/components/wallet/CollectionRecord";
import { fromAppTrade } from "@/lib/indexer/merge";
import type { WalletTradeLeg } from "@/lib/indexer/tradeReceipts";
import { IndexedTradeList, type TradeSnapshotScope } from "@/components/wallet/IndexedTradeList";
import { IndexedHistoryFields, type HistoryField } from "@/components/wallet/IndexedHistoryList";
import { IndexedOrderExport, IndexedTradeExport, type IndexedHistoryRange } from "@/components/wallet/IndexedHistoryExport";
import { ReadyToClaim } from "@/components/wallet/ReadyToClaim";
import { ExportCsvButton } from "@/components/common/ExportCsvButton";
import { OrderRecovery } from "@/components/trading/OrderRecovery";
import { ORDER_RECOVERY } from "@/copy/orderRecovery";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import { WALLET } from "@/lib/routes/wallet";
import { HISTORY_TAB, historyTab, type HistoryTab } from "@/lib/routes/history";
import { orderStatusText } from "@/lib/trading/orderStatus";
import { transferStatusKind } from "@/lib/wallet/transferStatus";
import { TRANSFER_STATUS } from "@/copy/transferStatus";

// The five existing URL keys remain the source of truth for links and notifications.
const sections = [
  { label: HISTORY.trades, lists: [{ tab: HISTORY_TAB.trades, label: HISTORY.tradeList }, { tab: HISTORY_TAB.orders, label: HISTORY.orderList }] },
  { label: HISTORY.transfers, lists: [{ tab: HISTORY_TAB.deposits, label: HISTORY.deposits }, { tab: HISTORY_TAB.withdrawals, label: HISTORY.withdrawals }] },
  { label: TERMS.waiting, lists: [{ tab: HISTORY_TAB.open, label: TERMS.waiting }] },
];

function HistoryNavigation({ tab, search, current }: {
  tab: HistoryTab; search: URLSearchParams; current: Ref<HTMLAnchorElement>;
}) {
  const active = sections.find(section => section.lists.some(list => list.tab === tab))!;
  const link = (target: HistoryTab, label: string, selected: boolean, list = false) => {
    const params = new URLSearchParams(search);
    params.set("tab", target);
    return <Link key={label} to={{ search: params.toString() }} replace
      ref={selected && (list || active.lists.length === 1) ? current : undefined}
      aria-current={selected ? "page" : undefined}
      className={`inline-flex items-center min-h-[44px] min-w-[44px] max-w-full [overflow-wrap:anywhere] rounded-lg px-3 py-2 text-sm font-semibold ${selected ? "bg-surface-2 text-text" : "text-muted hover:text-text"}`}>
      {label}
    </Link>;
  };
  return <>
    <nav aria-label={HISTORY.sections} className="flex flex-wrap gap-1">
      {sections.map(section => link(section === active ? tab : section.lists[0].tab, section.label, section === active))}
    </nav>
    {active.lists.length > 1 && <nav aria-label={HISTORY.lists} className="mt-1 flex flex-wrap gap-1">
      {active.lists.map(list => link(list.tab, list.label, list.tab === tab, true))}
    </nav>}
  </>;
}

function HistorySourceLag({ url, genesis }: { url: string; genesis: string }) {
  const health = useQuery({
    queryKey: ["history-indexer-health", url, genesis],
    queryFn: ({ signal }) => createIndexerClient({ url }).health(signal),
    refetchInterval: 60_000,
  });
  const lagTime = useLagTime();
  const result = health.data;
  if (health.isPending) return null;
  if (health.isError || !result?.ok || result.value.genesisHash?.toLowerCase() !== genesis.toLowerCase()) {
    return <p>{HISTORY.sourceUnknown}</p>;
  }
  const lag = blocksBehindTarget(result.value);
  return <p>{lag === 0n ? HISTORY.sourceAtTarget : HISTORY.sourceBehind(lag, lagTime(lag))}</p>;
}

type DateRange = { dateFrom: Date; dateTo: Date };
type TransferTab = "deposits" | "withdrawals";

export function History() {
  const currentList = useRef<HTMLAnchorElement>(null);
  const [search] = useSearchParams();
  const tab = historyTab(search.get("tab"));
  const session = useSessionProvider();
  const { selectedAddresses } = useProfile();
  const [transferRange, setTransferRange] = useState<DateRange | null>(null);
  const isTransfer = tab === HISTORY_TAB.deposits || tab === HISTORY_TAB.withdrawals;
  const range = isTransfer ? transferRange : session;
  const account = selectedAddresses?.mainAddress;
  const canReadSnapshot = (tab === HISTORY_TAB.trades || tab === HISTORY_TAB.orders) && account && accountHex(account).ok;
  const indexedRange = account && venueConfig.ok && (indexerSetting.state === "ready" || canReadSnapshot)
    ? {
        url: indexerSetting.state === "ready" ? indexerSetting.url : undefined,
        genesis: venueConfig.config.genesisHash,
        account,
        from: session.dateFrom,
        through: session.dateTo,
      }
    : null;
  return (
    <Page>
      {/* Named as the Funds page links it (docs/UX.md 1). The rest of this
          page's words are History v2, sprint 7. */}
      <PageTitle title={TERMS.history} subtitle={HISTORY.subtitle} />
      <ErrorBoundary label={ORDER_RECOVERY.title}><OrderRecovery onEmpty={() => currentList.current?.focus()} /></ErrorBoundary>
      {search.get("check") === "trade" && <p role="status" className="text-sm text-muted mb-3">{T.checkHistory}</p>}
      <ConnectGate label={HISTORY.connect}>
        <Card className="overflow-hidden">
          <div className="px-3 py-2 border-b border-border">
            <HistoryNavigation tab={tab} search={search} current={currentList} />
            {tab !== HISTORY_TAB.open && <HistoryRange
              key={`${isTransfer}-${range?.dateFrom.getTime()}-${range?.dateTo.getTime()}`}
              range={range}
              onApply={isTransfer ? setTransferRange : session.dispatchUserSessionData}
              onClear={isTransfer && transferRange ? () => setTransferRange(null) : undefined}
            />}
            <div className="mt-2 text-xs text-muted">
              <p>{HISTORY.coverage[tab]}</p>
              {tab === HISTORY_TAB.trades && <p>{HISTORY.newestTrades}</p>}
              {tab !== HISTORY_TAB.open && indexerSetting.state !== "none" && (
                indexerSetting.state === "ready" && venueConfig.ok
                  ? <HistorySourceLag url={indexerSetting.url} genesis={venueConfig.config.genesisHash} />
                  : <p>{HISTORY.sourceUnknown}</p>
              )}
              {tab !== HISTORY_TAB.open && indexerSetting.state === "none" && <p>{HISTORY.noSource}</p>}
            </div>
          </div>
          <div className="min-h-[300px]">
            <HistoryList tab={tab} transferRange={transferRange} indexedRange={indexedRange ?? undefined} />
          </div>
        </Card>
      </ConnectGate>
    </Page>
  );
}

function HistoryList({ tab, transferRange = null, indexedRange }: {
  tab: HistoryTab; transferRange?: DateRange | null; indexedRange?: IndexedHistoryRange;
}) {
  const { selectedAddresses } = useProfile();
  if (tab !== HISTORY_TAB.deposits && selectedAddresses?.mainAddress && !selectedAddresses.tradeAddress) {
    const prompt = <p className="px-4 py-6 text-sm text-muted">
      {HISTORY.keyNeeded}{" "}
      <Link className="inline-flex items-center max-w-full min-h-11 font-semibold text-text underline trade-focus" to={WALLET.accounts}>{TERMS.thisDevice}</Link>
    </p>;
    if (tab === HISTORY_TAB.withdrawals && indexerSetting.state === "ready" && venueConfig.ok) return <>
      {prompt}
      <IndexedSends items={[]} range={transferRange} recentAvailable={false} url={indexerSetting.url}
        genesis={venueConfig.config.genesisHash} account={selectedAddresses.mainAddress} />
    </>;
    return <>{prompt}
      {indexedRange && tab === HISTORY_TAB.trades && <IndexedTradeExport {...indexedRange} />}
      {indexedRange && tab === HISTORY_TAB.orders && <IndexedOrderExport {...indexedRange} />}
    </>;
  }
  if (tab === HISTORY_TAB.deposits || tab === HISTORY_TAB.withdrawals) return <TransferHistory tab={tab} range={transferRange} />;
  if (tab === HISTORY_TAB.orders) return <OrderHistoryRows range={indexedRange} />;
  if (tab === HISTORY_TAB.trades) return <TradeHistoryRows range={indexedRange} />;
  return <OpenOrders />;
}

export function OrderHistory() {
  return <HistoryList tab={HISTORY_TAB.orders} />;
}

export function TradeHistory() {
  return <HistoryList tab={HISTORY_TAB.trades} />;
}

function HistoryRange({ range, onApply, onClear }: {
  range: DateRange | null;
  onApply: (range: DateRange) => void;
  onClear?: () => void;
}) {
  const [from, setFrom] = useState(() => range ? format(range.dateFrom, "yyyy-MM-dd") : "");
  const [through, setThrough] = useState(() => range ? format(range.dateTo, "yyyy-MM-dd") : "");
  const start = parseISO(from);
  const end = endOfDay(parseISO(through));
  const valid = start.getTime() <= end.getTime();
  return <form className="mt-3 flex flex-wrap items-end gap-3 text-sm" onSubmit={event => {
    event.preventDefault();
    if (valid) onApply({ dateFrom: start, dateTo: end });
  }}>
    <label className="grid gap-1">{HISTORY.fromDate}
      <input type="date" required value={from} onChange={e => setFrom(e.target.value)} className="rounded border border-border bg-surface px-2 py-1" />
    </label>
    <label className="grid gap-1">{HISTORY.throughDate}
      <input type="date" required min={from} value={through} onChange={e => setThrough(e.target.value)} className="rounded border border-border bg-surface px-2 py-1" />
    </label>
    <Button size="sm" variant="secondary" type="submit" disabled={!valid}>{HISTORY.applyDates}</Button>
    {onClear && <Button size="sm" variant="secondary" type="button" onClick={onClear}>{HISTORY.showAllDates}</Button>}
  </form>;
}

// A <ListState/> element is never null: it renders nothing once its list is ready. So each tab
// returns it only while the list is not ready, and its rows from then on (lib/lists/listState).
const notReady = (state: ReactElement<ListStateInput>): boolean => resolveListState(state.props) !== "ready";

function Table({ cols, children }: { cols: string; children: React.ReactNode }) {
  return <div className="text-sm" style={{ ["--cols" as any]: cols }}>{children}</div>;
}
function HeadRow({ items, grid }: { items: string[]; grid: string }) {
  return (
    <div className={`grid ${grid} gap-2 px-4 py-2.5 text-xs font-semibold text-muted border-b border-border`}>
      {items.map((h) => <span key={h} className={h.startsWith("~") ? "text-right" : ""}>{h.replace("~", "")}</span>)}
    </div>
  );
}

function historyDate(timestamp: unknown): string | undefined {
  return timestamp instanceof Date && Number.isFinite(timestamp.getTime()) ? timestamp.toISOString() : undefined;
}

const localDay = (date: Date) => format(date, "yyyy-MM-dd");

// The list shows records without a date at its end. A file that joins two sources cannot place them.
function rangeCoverage(tab: "orders" | "trades" | TransferTab, hasUndated?: boolean, undated: string = HISTORY.undatedOmitted) {
  const coverage = HISTORY.coverage[tab];
  return hasUndated ? `${coverage} ${undated}` : coverage;
}

function exchangeRangeRead(tab: "orders" | "trades", connected: boolean, count: number, read: {
  isError: boolean; isLoading: boolean; waitingForConnection?: boolean; checkedAt?: number; hasUndated?: boolean;
  observedDates?: { earliest: string; latest: string } | null;
}) {
  if (read.isError) return { coverage: HISTORY.exchangeReadFailed };
  if (!connected || read.isLoading || read.waitingForConnection) return undefined;
  // A record without a date can belong to these dates, so it stops a file that says there are none.
  return { hasRows: count > 0, checkedAt: read.checkedAt, observedDates: read.observedDates,
    coverage: read.checkedAt === undefined ? HISTORY.missingRangeTime : rangeCoverage(tab, read.hasUndated) };
}

function RowDate({ timestamp }: { timestamp: unknown }) {
  const iso = historyDate(timestamp);
  return <small className="block text-muted">
    {iso ? <time dateTime={iso}>{HISTORY.utcTime(iso)}</time> : HISTORY.dateUnknown}
  </small>;
}

function OpenOrders() {
  const connected = useIsConnected();
  const { openOrders, isLoading, isError, checkedAt } = useOpenOrders();
  // Was `isLoading -> Loader; !length -> Empty`, with no failure branch at all.
  // Because these hooks use initialData: [], a failed read reached this code as
  // an empty array and rendered "No open orders" to someone who had some.
  const state = (
    <ListState
      // Account-scoped. Without this the panel spins forever for a
      // signed-out visitor: the hook reports itself as loading whenever it
      // cannot fetch, and with no account it can never fetch.
      isConnected={connected}
      isLoading={isLoading}
      isError={isError}
      count={openOrders?.length ?? 0}
      emptyText={HISTORY.noWaiting}
    />
  );
  const lastRead = connected && !isLoading && !isError && checkedAt !== undefined ? <LastRead checkedAt={checkedAt} /> : null;
  if (notReady(state)) return <>{lastRead}{state}</>;
  const rows = openOrders.map((order: Order & { id?: string; symbol?: string }) => {
    const market: Partial<Market> = order.market;
    return {
      order, market, id: order.orderId ?? order.id, pair: marketLabel(order.market, order.symbol),
      side: tradeSide(order.side) ?? undefined,
      price: historyPrice(order),
      remaining: remainingAmount(order),
      status: orderStatusText(order.status),
    };
  });
  const grid = "grid-cols-[1.5fr_1fr_1fr_1fr_1fr_0.8fr]";
  return (
    <Table cols="6">
      {lastRead}
      <div className="flex justify-end px-3 pt-2">
        <ExportCsvButton
          rows={rows}
          filenameLabel={TERMS.waiting}
          headers={[HISTORY.orderId, TERMINAL.pair, HISTORY.side, HISTORY.tradePrice, WAITING_TRADES.remaining, HISTORY.baseCoin, HISTORY.quoteCoin, HISTORY.orderStatus, HISTORY.dateColumn, HISTORY.coverageColumn, HISTORY.lastReadColumn, HISTORY.beforeFee, HISTORY.fee, HISTORY.afterFee, HISTORY.amountNote]}
          toRow={({ order, market, id, pair, side, price, remaining, status }) => [
            id,
            pair,
            side,
            price,
            remaining,
            market?.baseAsset?.ticker,
            market?.quoteAsset?.ticker,
            status,
            historyDate(order.timestamp),
            HISTORY.coverage.open,
            checkedAt === undefined ? undefined : new Date(checkedAt).toISOString(),
            ...["", "", ""], HISTORY.waitingFeeNote,
          ]}
        />
      </div>
      <HeadRow grid={grid} items={[TERMINAL.pair, HISTORY.side, `~${HISTORY.tradePrice}`, `~${WAITING_TRADES.remaining}`, `~${HISTORY.orderStatus}`, `~${TERMINAL.action}`]} />
      {rows.map(({ order, market, id, pair, side, price, remaining, status }, i) => (
        <div key={id ?? i} className={`grid ${grid} gap-2 px-4 py-3 border-b border-border/50 items-center`}>
          <span>{pair}<RowDate timestamp={order.timestamp} /></span>
          <span className={side ? (order.side === "Bid" ? "text-up" : "text-down") : "text-muted"}>{side ?? UNKNOWN_FIGURE}</span>
          <span className="text-right mono [overflow-wrap:anywhere]">{displayHistoryDecimal(price, market?.quotePrecision)}</span>
          <span className="text-right mono [overflow-wrap:anywhere]">{displayHistoryDecimal(remaining, market?.basePrecision)}</span>
          <span className="text-right text-muted">{status}</span>
          <span className="text-right">
            {/* The trading panel uses the same button and cancellation rules. */}
            <CancelOrderButton order={{ orderId: id, market: marketId(order.market) ?? order.symbol, status: order.status }} />
          </span>
        </div>
      ))}
    </Table>
  );
}

function OrderHistoryRows({ range }: { range?: IndexedHistoryRange }) {
  const { dateFrom, dateTo } = useSessionProvider();
  // rowsPerPage is a required argument - the previous `useOrderHistory() as any`
  // passed none, so the page size reached the API as undefined.
  const connected = useIsConnected();
  const recent = useOrderHistory(DEFAULT_BATCH_LIMIT);
  const { orderHistory, checkedAt, hasUndated, observedDates, isLoading, isError, waitingForConnection } = recent;
  const state = (
    <ListState
      // Account-scoped. Without this the panel spins forever for a
      // signed-out visitor: the hook reports itself as loading whenever it
      // cannot fetch, and with no account it can never fetch.
      isConnected={connected}
      isLoading={isLoading}
      isError={isError}
      count={orderHistory?.length ?? 0}
      emptyText={HISTORY.noOrders(localDay(dateFrom), localDay(dateTo))}
    />
  );
  const lastRead = connected && !isLoading && !isError && checkedAt !== undefined
    ? <LastRead checkedAt={checkedAt} hasUndated={hasUndated} observedDates={observedDates} /> : null;
  const indexed = range && <IndexedOrderExport {...range} exchange={exchangeRangeRead("orders", connected, orderHistory.length, recent)}
    renderDownload={connected && !isLoading && !isError && !waitingForConnection
    ? (rows, index) => <ReconciledOrderCsv indexed={rows} recent={orderHistory} index={index}
        exchangeTime={checkedAt === undefined ? "" : new Date(checkedAt).toISOString()} exchangeCoverage={rangeCoverage("orders", hasUndated)} />
    : undefined} />;
  if (connected && waitingForConnection) return <>
    <p role="status" className="px-4 py-6 text-sm text-muted">{HISTORY.ordersWaitingForConnection}</p>
    {indexed}
  </>;
  if (notReady(state)) return <>{lastRead}{state}{indexed}</>;
  const grid = "grid-cols-[1.5fr_1fr_1fr_1fr_1fr]";
  return (
    <><Table cols="5">
      {/* Exports exactly the rows rendered below, so a filtered view exports
          the filtered thing. Renders nothing when the list is empty. */}
      {lastRead}
      <div className="flex justify-end px-3 pt-2">
        <ExportCsvButton
          rows={orderHistory}
          label={range ? HISTORY.exportRecentOrders : undefined}
          filenameLabel="order history"
          headers={[TERMINAL.pair, HISTORY.side, HISTORY.tradePrice, HISTORY.orderAmount, HISTORY.orderStatus, HISTORY.orderId, HISTORY.recordedFill, HISTORY.baseCoin, HISTORY.quoteCoin, HISTORY.dateColumn, HISTORY.coverageColumn, HISTORY.rangeStart, HISTORY.rangeEnd, HISTORY.lastReadColumn, HISTORY.earliestRead, HISTORY.latestRead, HISTORY.snapshotEvidence]}
          toRow={(o: any) => [
            marketLabel(o.market, o.symbol),
            tradeSide(o.side),
            historyPrice(o),
            o.quantity,
            o.status,
            o.orderId,
            balanceText(o.filledQuantity),
            o.market?.baseAsset?.ticker,
            o.market?.quoteAsset?.ticker,
            historyDate(o.timestamp),
            rangeCoverage("orders", hasUndated, HISTORY.undatedLast),
            historyDate(dateFrom),
            historyDate(dateTo),
            checkedAt === undefined ? undefined : new Date(checkedAt).toISOString(),
            observedDates?.earliest,
            observedDates?.latest,
            HISTORY.snapshotUnchecked,
          ]}
        />
      </div>
      <HeadRow grid={grid} items={[TERMINAL.pair, HISTORY.side, `~${HISTORY.tradePrice}`, `~${HISTORY.orderAmount}`, `~${HISTORY.orderStatus}`]} />
      {orderHistory.map((o: any, i: number) => (
        <div key={i} className={`grid ${grid} gap-2 px-4 py-3 border-b border-border/50`}>
          <span className="min-w-0">
            <span>{marketLabel(o.market, o.symbol)}</span>
            <RowDate timestamp={o.timestamp} />
            <small className="block text-muted">{HISTORY.snapshotUnchecked}</small>
          </span>
          <span className={o.side === "Bid" ? "text-up" : o.side === "Ask" ? "text-down" : "text-muted"}>{tradeSide(o.side) ?? UNKNOWN_FIGURE}</span>
          <span className="text-right mono [overflow-wrap:anywhere]">{displayHistoryDecimal(historyPrice(o), o.market?.quotePrecision)}</span>
          <span className="text-right mono">{stepped(o.quantity, o.market?.basePrecision)}</span>
          <span className="text-right text-muted">{orderStatusText(o.status)}</span>
        </div>
      ))}
    </Table>{indexed}</>
  );
}

type RecentTrade = Trade & {
  market: Trade["market"] & Partial<Pick<Market, "basePrecision" | "quotePrecision">>;
  symbol?: string;
};

const recentTradeFields: HistoryField<RecentTrade>[] = [
  { label: HISTORY.tradeId, value: trade => trade.tradeId },
  { label: HISTORY.dateColumn, value: trade => historyDate(trade.timestamp) ?? null, time: true },
  { label: HISTORY.market, value: trade => marketLabel(trade.market, trade.symbol) },
  { label: HISTORY.side, value: trade => tradeSide(trade.side) },
  { label: HISTORY.tradePrice, value: trade => displayHistoryDecimal(historyPrice(trade), trade.market?.quotePrecision) },
  { label: HISTORY.recordedFill, value: trade => displayHistoryDecimal(executedAmount(trade), trade.market?.basePrecision) },
  { label: HISTORY.snapshotEvidence, value: () => HISTORY.snapshotUnchecked },
];

function TradeHistoryRows({ range }: { range?: IndexedHistoryRange }) {
  const recent = useTradeHistory(DEFAULT_BATCH_LIMIT);
  const connected = useIsConnected();
  if (!range) return <TradeHistoryContent recent={recent} connected={connected} />;
  return <IndexedTradeExport {...range} exchange={exchangeRangeRead("trades", connected, recent.trades.length, recent)}
    recent={recent.isError || recent.isLoading || recent.waitingForConnection ? undefined : recent.trades}
    renderHistory={(indexed, indexRead, snapshotScope) => <TradeHistoryContent recent={recent} connected={connected} indexed={indexed} indexRead={indexRead} snapshotScope={snapshotScope} />} />;
}

function TradeHistoryContent({ recent, connected, indexed, indexRead, snapshotScope }: {
  connected: boolean;
  snapshotScope?: TradeSnapshotScope;
  recent: ReturnType<typeof useTradeHistory>; indexed?: WalletTradeLeg[] | null; indexRead?: IndexRangeRead | null;
}) {
  const { dateFrom, dateTo } = useSessionProvider();
  const { trades, checkedAt, hasUndated, observedDates, isLoading, isError } = recent;
  const state = (
    <ListState
      // Account-scoped. Without this the panel spins forever for a
      // signed-out visitor: the hook reports itself as loading whenever it
      // cannot fetch, and with no account it can never fetch.
      isConnected={connected}
      isLoading={isLoading}
      isError={isError}
      count={trades?.length ?? 0}
      emptyText={HISTORY.noTrades(localDay(dateFrom), localDay(dateTo))}
    />
  );
  const lastRead = connected && !isLoading && !isError && checkedAt !== undefined
    ? <LastRead checkedAt={checkedAt} hasUndated={hasUndated} observedDates={observedDates} /> : null;
  const ready = !notReady(state);
  const csvRange = connected && !isLoading && !isError && !recent.waitingForConnection && indexRead ? {
    index: indexRead,
    exchangeTime: checkedAt === undefined ? "" : new Date(checkedAt).toISOString(),
    exchangeCoverage: rangeCoverage("trades", hasUndated),
  } : undefined;
  const indexedList = indexed && <IndexedTradeList rows={indexed} csvRange={csvRange} snapshotScope={snapshotScope}
    recent={ready ? { trades, render: trade => <IndexedHistoryFields fields={recentTradeFields} row={trade} /> } : undefined} />;
  if (connected && recent.waitingForConnection) return <>
    <p role="status" className="px-4 py-6 text-sm text-muted">{HISTORY.tradesWaitingForConnection}</p>
    {indexedList}
  </>;
  if (!ready) return <>{lastRead}{state}{indexedList}</>;
  // The recent export retains the entire exchange response. Rows with an unreadable ID or
  // time stay in the original table because they cannot safely be matched to an indexed fill.
  const separate = indexed ? trades.filter(trade => !fromAppTrade(trade)) : trades;
  const grid = "grid-cols-[1.5fr_1fr_1fr_1fr]";
  return (
    <Table cols="4">
      {lastRead}
      <div className="flex justify-end px-3 pt-2">
        <ExportCsvButton
          rows={trades}
          label={indexed !== undefined ? HISTORY.exportRecentTrades : undefined}
          filenameLabel="trade history"
          headers={[TERMINAL.pair, HISTORY.side, HISTORY.tradePrice, HISTORY.orderAmount, HISTORY.baseCoin, HISTORY.quoteTotal, HISTORY.quoteCoin, HISTORY.receivedCoin, HISTORY.beforeFee, HISTORY.tradeFee, HISTORY.afterFee, HISTORY.dateColumn, HISTORY.coverageColumn, HISTORY.rangeStart, HISTORY.rangeEnd, HISTORY.lastReadColumn, HISTORY.earliestRead, HISTORY.latestRead, HISTORY.snapshotEvidence]}
          toRow={(t: any) => [
            marketLabel(t.market, t.symbol),
            tradeSide(t.side),
            historyPrice(t),
            executedAmount(t),
            t.market?.baseAsset?.ticker,
            balanceText(t.quote_qty),
            t.market?.quoteAsset?.ticker,
            t.received?.coin,
            t.received?.gross,
            t.received?.fee,
            t.received?.net,
            historyDate(t.timestamp),
            rangeCoverage("trades", hasUndated, HISTORY.undatedLast),
            historyDate(dateFrom),
            historyDate(dateTo),
            checkedAt === undefined ? undefined : new Date(checkedAt).toISOString(),
            observedDates?.earliest,
            observedDates?.latest,
            HISTORY.snapshotUnchecked,
          ]}
        />
      </div>
      {indexedList}
      {indexed && separate.length > 0 && <p className="px-4 py-2 text-sm text-muted">{HISTORY.unmatchedTrades}</p>}
      {separate.length > 0 && <HeadRow grid={grid} items={[TERMINAL.pair, HISTORY.side, `~${HISTORY.tradePrice}`, `~${HISTORY.orderAmount}`]} />}
      {separate.map((t: RecentTrade, i: number) => (
        <div key={i} className={`grid ${grid} gap-2 px-4 py-3 border-b border-border/50`}>
          <span className="min-w-0">
            <span>{marketLabel(t.market, t.symbol)}</span>
            {t.tradeId && <small className="block text-muted [overflow-wrap:anywhere]">{t.tradeId}</small>}
            <RowDate timestamp={t.timestamp} />
            <small className="block text-muted">{HISTORY.snapshotUnchecked}</small>
          </span>
          <span className={t.side === "Bid" ? "text-up" : "text-down"}>{tradeSide(t.side) ?? UNKNOWN_FIGURE}</span>
          <span className="text-right mono [overflow-wrap:anywhere]">{displayHistoryDecimal(historyPrice(t), t.market?.quotePrecision)}</span>
          <span className="text-right mono [overflow-wrap:anywhere]">{displayHistoryDecimal(executedAmount(t), t.market?.basePrecision)}</span>
        </div>
      ))}
    </Table>
  );
}

function validReadTime(time: number | undefined) {
  return typeof time === "number" && Number.isFinite(new Date(time).getTime()) ? time : undefined;
}

function TransferHistory({ tab, range }: { tab: TransferTab; range: DateRange | null }) {
  const connected = useIsConnected();
  const { selectedAddresses } = useProfile();
  const transfers = useTransactions();
  const isSend = tab === HISTORY_TAB.withdrawals;
  const items = isSend ? transfers.allWithdrawals : transfers.deposits;
  const state = <ListState
    isConnected={connected}
    isLoading={isSend ? transfers.isWithdrawLoading : transfers.isDepositLoading}
    isError={isSend ? transfers.isWithdrawError : transfers.isDepositError}
    count={items?.length ?? 0}
    emptyText={range ? HISTORY.noMatchingTransfers : isSend ? HISTORY.noRecentSends : HISTORY.noRecentAdds}
  />;
  const listState = resolveListState(state.props);
  const readTime = isSend ? transfers.withdrawCheckedAt : transfers.depositCheckedAt;
  const checkedAt = validReadTime(readTime);
  const recentAvailable = listState === "empty" || listState === "ready";
  const lastRead = recentAvailable && checkedAt !== undefined
    ? <LastRead checkedAt={checkedAt} label={HISTORY.transferLastRead} /> : null;
  const account = selectedAddresses?.mainAddress;
  const recentDetails = recentAvailable && range && checkedAt !== undefined && venueConfig.ok && account && accountHex(account).ok
    ? <RecentTransferDetails items={items} tab={tab} range={range} checkedAt={checkedAt}
        account={account} genesis={venueConfig.config.genesisHash}
        indexGap={indexerSetting.state === "ready" ? HISTORY.indexReadFailed : HISTORY.indexNotRead} />
    : null;
  if (connected && indexerSetting.state === "ready" && venueConfig.ok && account) {
    return <>{lastRead}
      {listState !== "ready" && listState !== "empty" && state}
      {isSend ? <IndexedSends items={listState === "ready" ? items : []} emptyState={listState === "empty" ? state : null}
        recentAvailable={recentAvailable} recentDetails={recentDetails}
        range={range} checkedAt={recentAvailable ? checkedAt : undefined} url={indexerSetting.url} genesis={venueConfig.config.genesisHash} account={account} />
        : <IndexedDeposits items={listState === "ready" ? items : []} range={range} checkedAt={checkedAt}
          url={indexerSetting.url} config={venueConfig.config} account={account} recentFailed={state.props.isError} recentAvailable={recentAvailable} recentDetails={recentDetails}
          emptyState={listState === "empty" ? state : null} />}
    </>;
  }
  if (listState !== "ready") return <>{lastRead}{state}{recentDetails}</>;
  return <>
    {lastRead}
    {isSend && <ReadyToClaim withdrawals={items} />}
    <TransferRows items={items} tab={tab} range={range} checkedAt={checkedAt} />
    {recentDetails}
  </>;
}

type TransferPager = ReturnType<typeof useIndexedHistoryPages>;
function transferPageRead(pages?: readonly { source?: IndexerHealth; readAt?: number }[]) {
  // The newest records come first, so nothing newer than the first page was read.
  const page = pages?.[0];
  if (!page) return undefined;
  // Cached pages from before source coverage was retained still supply their transfer rows.
  if (!page.source) return null;
  return { readAt: validReadTime(page.readAt), height: page.source.lastProcessedHeight,
    target: page.source.targetHeight, gap: blocksBehindTarget(page.source) };
}
type TransferRowsProps = {
  items: CheckedSend[]; tab: TransferTab; range: DateRange | null; checkedAt?: number; coverage?: string;
  pageRead?: ReturnType<typeof transferPageRead>;
  reportFor?: TransferReportScope;
};

function TransferReadButtons({ pager, pageRead, firstLabel, nextLabel, rangeLabel }: {
  pager: TransferPager; pageRead?: ReturnType<typeof transferPageRead>; firstLabel: string; nextLabel: string; rangeLabel?: string;
}) {
  const { list, readPage, readRange, reading, stopRange, sourceChanged } = pager;
  const lagTime = useLagTime();
  const busy = list.fetchStatus !== "idle";
  const more = !sourceChanged && list.hasNextPage;
  return <>
    <Button size="sm" variant="secondary" disabled={busy || reading} onClick={() => void readPage()}>
      {more ? nextLabel : firstLabel}
    </Button>
    {rangeLabel && (reading || sourceChanged || !list.data || more) && <Button size="sm" variant="secondary" className="ml-2"
      disabled={!reading && busy} onClick={reading ? stopRange : () => void readRange()}>
      {reading ? HISTORY.stopReading : rangeLabel}
    </Button>}
    {list.isPaused && <p role="status" className="text-xs text-muted">{HISTORY.indexWaitingConnection}</p>}
    {pageRead === null && <p className="text-xs text-muted">{HISTORY.lastPageUnknown}</p>}
    {pageRead && <>
      {pageRead.readAt !== undefined && <LastRead checkedAt={pageRead.readAt} label={HISTORY.indexedLastRead} />}
      <p className="text-xs text-muted">{pageRead.gap === 0n ? HISTORY.lastPageAtTarget : HISTORY.lastPageBehind(pageRead.gap, lagTime(pageRead.gap))}</p>
    </>}
  </>;
}

function IndexedDeposits({ items, range, checkedAt, url, config, account, emptyState, recentFailed, recentAvailable, recentDetails }: {
  items: Transaction[]; range: DateRange | null; checkedAt?: number; url: string; config: VenueConfig; account: string;
  emptyState: ReactElement | null; recentFailed?: boolean; recentAvailable: boolean; recentDetails?: ReactElement | null;
}) {
  const pager = useIndexedHistoryPages("deposits", url, config.genesisHash, account, range?.dateFrom.getTime(), range?.dateTo.getTime());
  const { list, sourceChanged, paused } = pager;
  const { assets } = useOrderbookService();
  const data = sourceChanged ? undefined : list.data;
  const pageRead = transferPageRead(data?.pages);
  const events = data?.pages.flatMap(page => page.rows) ?? [];
  const { rows, checks, unresolved } = useIndexedDeposits(items, events, assets, url, config, account);
  const hasMore = !sourceChanged && list.hasNextPage;
  const behind = !!pageRead && isBehind(pageRead.gap);
  const allRead = range && data && !behind && !hasMore && list.fetchStatus === "idle" && !list.isError && !unresolved;
  const reportFor = allRead ? { account, genesis: config.genesisHash, indexOnly: !recentAvailable } : undefined;
  const messages = [allRead && HISTORY.allDepositPages, behind && HISTORY.indexCatchingUp, paused && HISTORY.depositRangePaused, data && HISTORY.depositPagesRead, recentFailed && HISTORY.depositLogFailed, hasMore && HISTORY.depositsRemain,
    list.isError && (sourceChanged ? HISTORY.collectionSourceChanged : HISTORY.depositPagesFailed),
    data && !events.length && !list.isError && HISTORY.depositsEmpty, unresolved && HISTORY.depositMatches].filter(Boolean);
  return <>
    <div className="px-4 py-2">
      <TransferReadButtons pager={pager} pageRead={pageRead} firstLabel={HISTORY.olderDeposits} nextLabel={HISTORY.moreDeposits}
        rangeLabel={range ? HISTORY.readRangeDeposits : undefined} />
      <div role="status" className="text-sm text-muted">{messages.map(m => <p key={String(m)}>{m}</p>)}</div>
      {checks.map(({ id, proof }) => <div key={id} role="group" aria-label={HISTORY.depositEvent + " " + id} className="text-sm">
        <span>{HISTORY.depositEvent} {id} </span>
        <Button size="sm" variant="secondary" disabled={proof.isFetching} onClick={() => void proof.refetch()}>{HISTORY.checkDeposit}</Button>
        {proof.isError && <span role="status">{HISTORY.collectionFailed}</span>}
      </div>)}
    </div>
    {list.isError && !list.isFetching && recentDetails}
    {rows.length || reportFor ? <TransferRows items={rows} pageRead={pageRead} tab="deposits" range={range} checkedAt={checkedAt}
      reportFor={reportFor}
      coverage={[HISTORY.coverage.deposits, ...messages].join(" ")} /> : emptyState}
  </>;
}

function IndexedSends({ items, range, checkedAt, url, genesis, account, emptyState, recentAvailable, recentDetails }: {
  items: Transaction[]; range: DateRange | null; checkedAt?: number; url: string; genesis: string; account: string; emptyState?: ReactElement | null; recentAvailable: boolean; recentDetails?: ReactElement | null;
}) {
  const recent = useCheckedSends(items, url, genesis, account);
  const pager = useIndexedHistoryPages("withdrawals", url, genesis, account,
    range?.dateFrom.getTime(), range?.dateTo.getTime());
  const { list, paused, sourceChanged } = pager;
  const { assets } = useOrderbookService();
  const data = sourceChanged ? undefined : list.data;
  const pageRead = transferPageRead(data?.pages);
  const hasMore = !sourceChanged && list.hasNextPage;
  const issue = sourceChanged ? HISTORY.collectionSourceChanged : HISTORY.collectionsFailed;
  const events = data?.pages.flatMap(page => page.rows) ?? [];
  const { rows, confirmed, conflict, maybeTwice } = mergeCollectedSends(recent, events, [...assets, ...items.map(row => row.asset)]);
  const source = recentAvailable ? HISTORY.collectionsCoverage : HISTORY.onlyCollections;
  const behind = !!pageRead && isBehind(pageRead.gap);
  const allRead = range && data && !behind && !hasMore && list.fetchStatus === "idle" && !list.isError && !conflict;
  // One send may show twice until the exchange names it. A list older than the records is read again.
  const lastPageAt = Math.max(...(data?.pages ?? []).map(page => page.readAt ?? 0));
  const olderList = maybeTwice && checkedAt !== undefined && checkedAt < lastPageAt;
  const queryClient = useQueryClient();
  useEffect(() => {
    if (olderList) void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.transactions(account, "WITHDRAW") });
  }, [olderList, queryClient, account]);
  const reportFor = allRead ? { account, genesis, indexOnly: !recentAvailable } : undefined;
  const coverage = data || list.isError ? [data ? source : HISTORY.coverage.withdrawals, hasMore && HISTORY.collectionsRemain,
    list.isError && issue, conflict && HISTORY.collectionsConflict, behind && HISTORY.indexCatchingUp, maybeTwice && HISTORY.sendMaybeTwice, allRead && HISTORY.allCollectionPages].filter(Boolean).join(" ") : undefined;
  return <>
    <ReadyToClaim withdrawals={items.filter(row => stillUncollected(row, confirmed))} />
    <div className="px-4 py-2">
      <TransferReadButtons pager={pager} pageRead={pageRead} firstLabel={HISTORY.loadCollections} nextLabel={HISTORY.moreCollections}
        rangeLabel={range ? HISTORY.readRangeCollections : undefined} />
      <div role="status" className="text-sm text-muted">
        {data && <p>{source}</p>}
        {hasMore && <p>{HISTORY.collectionsRemain}</p>}
        {behind && <p>{HISTORY.indexCatchingUp}</p>}
        {maybeTwice && <p>{HISTORY.sendMaybeTwice}</p>}
        {paused && <p>{HISTORY.rangeReadPaused}</p>}
        {allRead && <p>{HISTORY.allCollectionPages}</p>}
        {list.isError && <p>{issue}</p>}
        {data && !events.length && !list.isError && <p>{HISTORY.collectionsEmpty}</p>}
        {conflict && <p>{HISTORY.collectionsConflict}</p>}
      </div>
    </div>
    {list.isError && !list.isFetching && recentDetails}
    {rows.length || reportFor ? <TransferRows items={rows} pageRead={pageRead} tab="withdrawals" range={range} checkedAt={checkedAt}
      reportFor={reportFor} coverage={coverage} /> : emptyState}
  </>;
}

function TransferRows({ items, tab, range, checkedAt, coverage, pageRead, reportFor }: TransferRowsProps) {
  const rows = range ? items.filter(row => {
    const date = transferDate(row);
    return date && date >= range.dateFrom && date <= range.dateTo;
  }) : items;
  const hasUndated = range !== null && items.some(row => !transferDate(row));
  return <>
    {hasUndated && <p className="px-4 py-2 text-sm text-muted">{HISTORY.undatedOmitted}</p>}
    {rows.length > 0
      ? <TxList items={rows} pageRead={pageRead} tab={tab} range={range} coverage={coverage} hasUndated={hasUndated} checkedAt={checkedAt} />
      : <div className="space-y-2 px-4 py-6">
          {range && reportFor ? <TransferRangeDetails scope={reportFor} tab={tab} range={range}
            pageRead={pageRead} checkedAt={checkedAt} coverage={coverage} hasUndated={hasUndated} />
            : <p className="text-sm text-muted">{HISTORY.noMatchingTransfers}</p>}
        </div>}
  </>;
}

function transferAmount(row: { amountText?: string; amount: unknown }): string | null {
  if (row.amountText !== undefined) return balanceText(row.amountText);
  return balanceText(typeof row.amount === "number" ? numberText(row.amount) : row.amount);
}

/**
 * Deposits and withdrawals share a shape, so they share a list and one export.
 *
 * The selected tab names the file. Passing it rather than deriving it keeps the two tabs
 * from producing identically-named downloads, which is how a user ends up with
 * `(1)` suffixes and no idea which is which.
 *
 * A status is said through its plain kind (lib/wallet/transferStatus.ts), on
 * screen and in the file: the venue service's "DISPUTED: the slow lane waits
 * for a dispute on an earlier snapshot" is never shown, and an unknown or
 * missing status reads as not known (story R1, sprint 10).
 */
function TxList({ items, tab, range, hasUndated, checkedAt, coverage, pageRead }: TransferRowsProps & { hasUndated: boolean }) {
  const includePage = range !== null || pageRead !== undefined;
  const pageHeaders = includePage ? transferPageHeaders : [];
  const pageCells = includePage ? transferPageCells(pageRead) : [];
  const readTime = checkedAt === undefined ? undefined : new Date(checkedAt).toISOString();
  const grid = "grid-cols-[1.5fr_1fr_1.5fr]";
  const isSend = tab === HISTORY_TAB.withdrawals;
  const direction = isSend ? "withdrawal" : "deposit";
  const hasDepositEvents = !isSend && items.some(t => t.depositRecord);
  const referenceLabel = isSend ? HISTORY.sendReference : HISTORY.depositReference;
  const referenceOf = (row: { networkRecord?: { id: string }; ingressNonce?: string; snapshot_id?: number; index?: number }) => {
    if (isSend && row.networkRecord) return row.networkRecord.id;
    if (isSend) return hasSendReference(row) ? `${row.snapshot_id}-${row.index}` : null;
    const nonce = row.ingressNonce;
    return typeof nonce === "string" && /^(0|[1-9][0-9]*)$/.test(nonce) ? nonce : null;
  };
  const logBlockOf = (row: { logReadBlock?: string }) =>
    !isSend && depositHash(row.logReadBlock) ? row.logReadBlock : null;
  const statusText = (t: CheckedSend) => {
    if (isSend && (t.networkRecord || (!t.collection?.isError && t.collection?.data?.ok && t.collection.data.value))) {
      return HISTORY.indexedCollection;
    }
    if (t.depositRecord && t.sourceIndex === undefined) return HISTORY.depositReceipt;
    return TRANSFER_STATUS[transferStatusKind(t.status, direction)];
  };
  return (
    <Table cols="3">
      <div className="flex justify-end px-3 pt-2">
        <ExportCsvButton
          rows={items}
          filenameLabel={tab}
          headers={[HISTORY.asset, HISTORY.orderAmount, HISTORY.orderStatus, HISTORY.dateColumn, HISTORY.coverageColumn, referenceLabel, ...(isSend ? [] : [HISTORY.depositLogBlock]), HISTORY.rangeStart, HISTORY.rangeEnd, HISTORY.lastReadColumn, ...(isSend ? [HISTORY.collectionDateColumn, HISTORY.unitsColumn] : hasDepositEvents ? [HISTORY.depositEvent, HISTORY.collectionTransaction, HISTORY.unitsColumn] : []), ...pageHeaders, HISTORY.beforeFee, HISTORY.fee, HISTORY.afterFee, HISTORY.amountNote]}
          toRow={(t: any) => [
            t.asset?.ticker ?? t.asset ?? t.ticker,
            transferAmount(t),
            statusText(t),
            historyDate(transferDate(t)),
            [coverage ?? HISTORY.coverage[tab], hasUndated && HISTORY.undatedOmitted].filter(Boolean).join(" "),
            referenceOf(t),
            ...(isSend ? [] : [logBlockOf(t)]),
            historyDate(range?.dateFrom),
            historyDate(range?.dateTo),
            (t.networkRecord || t.depositRecord) && t.sourceIndex === undefined ? undefined : readTime,
            ...(isSend ? [historyDate(t.collectedAt), t.networkRecord?.amount] : hasDepositEvents ? [t.depositRecord?.id, t.depositRecord?.extrinsicHash, t.depositRecord?.amount] : []),
            ...pageCells,
            transferAmount(t), ...["", ""], HISTORY.transferFeeNote,
          ]}
        />
      </div>
      <HeadRow grid={grid} items={[HISTORY.asset, `~${HISTORY.orderAmount}`, `~${HISTORY.orderStatus}`]} />
      {items.map((t: any, i: number) => {
        const reference = referenceOf(t);
        const logBlock = logBlockOf(t);
        return (
          <div key={t.sourceIndex ?? t.networkRecord?.id ?? t.depositRecord?.id ?? i} className={`grid ${grid} gap-2 px-4 py-3 border-b border-border/50`}>
            <span className="min-w-0">{t.asset?.ticker ?? t.asset ?? t.ticker}
              {(!t.collectedAt || historyDate(t.timestamp)) && <RowDate timestamp={t.timestamp} />}
              {reference && <small className="block text-muted">{referenceLabel} {reference}</small>}
              {logBlock && <small className="block break-all text-muted">{HISTORY.depositLogBlock} {logBlock}</small>}
              {t.depositRecord && <small className="block break-all text-muted">
                {HISTORY.depositEvent} {t.depositRecord.id}
                <TransferRecordLink kind="deposit" record={t.depositRecord} />
                <span className="block">{HISTORY.collectionBlock(t.depositRecord.blockNumber)}</span>
                {t.depositRecord.extrinsicHash && <span className="block">{HISTORY.collectionTransaction} <span>{t.depositRecord.extrinsicHash}</span></span>}
              </small>}
              {t.networkRecord ? <CollectionDetails record={t.networkRecord} /> : t.collection && <CollectionRecord query={t.collection} />}
            </span>
            <span className="text-right mono [overflow-wrap:anywhere]">{amountText(transferAmount(t), 38) || ((t.networkRecord || t.depositRecord) ? HISTORY.rawUnits((t.networkRecord ?? t.depositRecord).amount) : UNKNOWN_FIGURE)}</span>
            <span className="text-right text-muted">{statusText(t)}</span>
          </div>
        );
      })}
    </Table>
  );
}
