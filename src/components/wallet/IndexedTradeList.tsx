import type { ReactNode } from "react";
import { HISTORY as H } from "@/copy/history";
import { fromAppTrade, mergeTrades } from "@/lib/indexer/merge";
import type { Trade } from "@orderbook/core/utils/orderbookService/types";
import type { WalletTradeLeg } from "@/lib/indexer/tradeReceipts";
import type { IndexedTrade } from "@/lib/indexer/types";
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

export function tradeCsvCells(leg: WalletTradeLeg) {
  const { fill } = leg;
  const secondLeg = leg.role === "taker" && fill.maker === fill.taker;
  return [fill.id, date(fill), fill.market, roleName(leg), sideName(leg),
    secondLeg ? "" : fill.lots, fill.price, secondLeg ? "" : fill.quoteAmount,
    leg.coin, leg.fee, leg.gross ?? "", leg.net ?? "", fill.snapshotId, fill.blockNumber, evidence(fill),
    leg.side === "buy" ? (leg.gross === null ? H.buyTotalsUnknown : H.matchedBuyTotals) : "", secondLeg ? H.fillReportedOnce : ""];
}

type RecentTrades = { trades: Trade[]; render: (trade: Trade) => ReactNode };

export function IndexedTradeList({ rows, recent }: { rows: WalletTradeLeg[]; recent?: RecentTrades }) {
  const receipts = new Map<string, WalletTradeLeg[]>();
  for (const leg of rows) {
    const group = receipts.get(leg.fill.id);
    if (group) group.push(leg);
    else receipts.set(leg.fill.id, [leg]);
  }
  const indexed = Array.from(receipts.values(), legs => legs[0].fill);
  const fills = mergeTrades(recent?.trades ?? [], indexed, fromAppTrade, { revocationsChecked: false }).rows.reverse();
  return <IndexedHistoryList rows={fills} title={recent ? H.tradesForDates : H.indexedTrades}
    newer={H.newerTrades} older={H.olderTrades} pageLabel={H.tradePage} renderRow={row => {
      if (row.source === "gateway") return <>
        <p className="mb-2 text-xs text-muted">{H.exchangeRecord}</p>
        {recent?.render(row.trade)}
      </>;
      return <>
        {recent && <p className="mb-2 text-xs text-muted">{H.indexRecord}</p>}
        <IndexedHistoryFields fields={fillFields} row={row.trade} />
        {receipts.get(row.id)!.map(leg => <div key={leg.role} role="group" aria-label={roleName(leg)} className="mt-3 border-l-2 border-border pl-3">
          <IndexedHistoryFields fields={receiptFields} row={leg} />
          {leg.side === "buy" && <p className="mt-1 text-xs text-muted">{leg.gross === null ? H.buyReceiptsUnknown : H.matchedBuyTotals}</p>}
        </div>)}
      </>;
    }} />;
}
