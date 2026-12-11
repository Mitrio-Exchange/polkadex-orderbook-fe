import type { ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/ui";
import { venueService } from "@orderbook/core/utils/orderbookService/venue/service";
import type { TradeSnapshotAnchor } from "@orderbook/core/utils/orderbookService/venue/chain";
import { HISTORY as H } from "@/copy/history";
import { fromAppTrade, mergeTrades } from "@/lib/indexer/merge";
import type { Trade } from "@orderbook/core/utils/orderbookService/types";
import type { WalletTradeLeg } from "@/lib/indexer/tradeReceipts";
import type { IndexedTrade } from "@/lib/indexer/types";
import { ReconciledTradeCsv, type TradeCsvRange } from "./TradeCsv";
import { IndexedHistoryFields, IndexedHistoryList, type HistoryField } from "./IndexedHistoryList";

const roleName = (leg: WalletTradeLeg) => leg.role === "maker" ? H.maker : H.taker;
const sideName = (leg: WalletTradeLeg) => leg.side === "sell" ? H.sell : H.buy;
const evidence = (fill: IndexedTrade) => fill.revoked ? H.revoked : H.snapshotUnchecked;
const date = (fill: IndexedTrade) => new Date(fill.tsMs).toISOString();

const fillFields: HistoryField<IndexedTrade>[] = [
  { label: H.tradeId, value: fill => fill.id },
  { label: H.dateColumn, value: date, time: true },
  { label: H.market, value: fill => fill.market },
  { label: H.lots, value: fill => fill.lots },
  { label: H.unitPrice, value: fill => fill.price },
  { label: H.quoteUnits, value: fill => fill.quoteAmount },
  { label: H.snapshot, value: fill => fill.snapshotId },
  { label: H.block, value: fill => fill.blockNumber },
  { label: H.snapshotEvidence, value: evidence },
];
const receiptFields: HistoryField<WalletTradeLeg>[] = [
  { label: H.role, value: roleName }, { label: H.side, value: sideName },
  { label: H.receivedCoin, value: leg => leg.coin }, { label: H.feeUnits, value: leg => leg.fee },
  { label: H.grossUnits, value: leg => leg.gross }, { label: H.netUnits, value: leg => leg.net },
];

export type TradeSnapshotScope = { genesis: string; markWithdrawn: (id: string) => void };

const anchorFields: HistoryField<TradeSnapshotAnchor>[] = [
  { label: H.finalizedHash, value: anchor => anchor.finalizedHash },
  { label: H.finalizedHeight, value: anchor => anchor.finalizedHeight },
  { label: H.outcomesRoot, value: anchor => anchor.outcomesRoot },
];

function TradeSnapshotCheck({ fill, scope }: { fill: IndexedTrade; scope: TradeSnapshotScope }) {
  const check = useMutation({
    retry: false, networkMode: "always",
    mutationFn: async () => {
      const result = await venueService().tradeSnapshotAnchor({
        genesis: scope.genesis, snapshotId: fill.snapshotId, blockNumber: fill.blockNumber,
      });
      if (result.status === "revoked") scope.markWithdrawn(result.snapshotId);
      return result;
    },
  });
  return <div className="my-2">
    <Button size="sm" variant="secondary" disabled={check.isPending} onClick={() => check.mutate()}>
      {check.isPending ? H.checkingSnapshot : H.checkSnapshot}
    </Button>
    <div role="status" className="text-sm">
      {check.isError && H.snapshotReadFailed}
      {check.data && check.data.status !== "revoked" && <>
        <IndexedHistoryFields fields={anchorFields} row={check.data} />
        <p>{check.data.status === "disputed" ? H.snapshotDisputed :
          /^0x0{64}$/i.test(check.data.outcomesRoot) ? H.emptySnapshot : H.tradeFilePending}</p>
      </>}
    </div>
  </div>;
}

type RecentTrades = { trades: Trade[]; render: (trade: Trade) => ReactNode };

export function IndexedTradeList({ rows, recent, csvRange, snapshotScope }: { rows: WalletTradeLeg[]; snapshotScope?: TradeSnapshotScope; recent?: RecentTrades; csvRange?: TradeCsvRange }) {
  const receipts = new Map<string, WalletTradeLeg[]>();
  for (const leg of rows) {
    const group = receipts.get(leg.fill.id);
    if (group) group.push(leg);
    else receipts.set(leg.fill.id, [leg]);
  }
  const indexed = Array.from(receipts.values(), legs => legs[0].fill);
  const merged = mergeTrades(recent?.trades ?? [], indexed, fromAppTrade, { revocationsChecked: false });
  const fills = merged.rows.reverse();
  return <>
    {csvRange && <ReconciledTradeCsv fills={fills} receipts={receipts} range={csvRange} recent={recent?.trades ?? []} rejected={merged.rejected} />}
    <IndexedHistoryList rows={fills} title={recent ? H.tradesForDates : H.indexedTrades}
      newer={H.newerTrades} older={H.olderTrades} pageLabel={H.tradePage} renderRow={row => {
        if (row.source === "gateway") return <>
          <p className="mb-2 text-xs text-muted">{H.exchangeRecord}</p>
          {recent?.render(row.trade)}
        </>;
        return <>
          {recent && <p className="mb-2 text-xs text-muted">{H.indexRecord}</p>}
          <IndexedHistoryFields fields={fillFields} row={row.trade} />
          {snapshotScope && !row.trade.revoked && <TradeSnapshotCheck key={JSON.stringify([snapshotScope.genesis, row.trade.snapshotId, row.trade.blockNumber])}
            fill={row.trade} scope={snapshotScope} />}
          {receipts.get(row.id)!.map(leg => <div key={leg.role} role="group" aria-label={roleName(leg)} className="mt-3 border-l-2 border-border pl-3">
            <IndexedHistoryFields fields={receiptFields} row={leg} />
            {leg.side === "buy" && <p className="mt-1 text-xs text-muted">{leg.gross === null ? H.buyReceiptsUnknown : H.matchedBuyTotals}</p>}
          </div>)}
        </>;
      }} />
  </>;
}
