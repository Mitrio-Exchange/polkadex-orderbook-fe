import { useMemo } from "react";
import { HISTORY as H } from "@/copy/history";
import { compareTrades } from "@/lib/indexer/order";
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
    leg.side === "buy" ? H.buyTotalsUnknown : "", secondLeg ? H.fillReportedOnce : ""];
}

type TradeGroup = { id: string; fill: IndexedTrade; legs: WalletTradeLeg[] };

function groupByFill(rows: WalletTradeLeg[]) {
  const groups = new Map<string, TradeGroup>();
  for (const leg of rows) {
    const { fill } = leg;
    const group = groups.get(fill.id);
    if (group) group.legs.push(leg);
    else groups.set(fill.id, { id: fill.id, fill, legs: [leg] });
  }
  return [...groups.values()].sort((a, b) => b.fill.tsMs - a.fill.tsMs || compareTrades(b.fill, a.fill));
}

export function IndexedTradeList({ rows }: { rows: WalletTradeLeg[] }) {
  const fills = useMemo(() => groupByFill(rows), [rows]);
  return <IndexedHistoryList rows={fills} title={H.indexedTrades} newer={H.newerTrades} older={H.olderTrades}
    pageLabel={H.tradePage} renderRow={({ fill, legs }) => <>
      <IndexedHistoryFields fields={fillFields} row={fill} />
      {legs.map(leg => <div key={leg.role} role="group" aria-label={roleName(leg)} className="mt-3 border-l-2 border-border pl-3">
        <IndexedHistoryFields fields={receiptFields} row={leg} />
        {leg.side === "buy" && <p className="mt-1 text-xs text-muted">{H.buyReceiptsUnknown}</p>}
      </div>)}
    </>} />;
}
