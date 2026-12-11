import { ExportCsvButton } from "@/components/common/ExportCsvButton";
import { HISTORY as H } from "@/copy/history";
import { accountHex } from "@/lib/indexer/account";
import type { IndexedTrade } from "@/lib/indexer/types";
import { Button } from "@/ui";
import { useIndexedHistoryPages } from "./collectedSends";

const headers = [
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
  H.rangeStart,
  H.rangeEnd,
  H.lastReadColumn,
  H.coverageColumn,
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

export function IndexedTradeExport({ url, genesis, account, from, through }: {
  url: string; genesis: string; account: string; from: Date; through: Date;
}) {
  const { list, readRange, reading, stopRange, paused, sourceChanged } =
    useIndexedHistoryPages("trades", url, genesis, account, from.getTime(), through.getTime());
  const complete = list.isSuccess && !list.hasNextPage && !list.isFetching;
  const fills = complete ? list.data.pages.flatMap(page => page.rows) : [];
  const key = accountHex(account);
  const rows = key.ok && complete ? tradeLegs(fills, key.hex) : null;
  const checkedAt = list.dataUpdatedAt ? new Date(list.dataUpdatedAt).toISOString() : "";
  const status = sourceChanged ? H.collectionSourceChanged : list.isError ? H.depositPagesFailed
    : complete ? (rows === null ? H.indexedTradesConflict : fills.length ? H.indexedTradeCount(fills.length) : H.indexedTradesEmpty)
    : paused ? H.depositRangePaused : list.hasNextPage ? H.indexedTradesPartial : null;
  return <div className="border-t border-border px-4 py-3">
    <Button size="sm" variant="secondary" onClick={reading ? stopRange : () => void readRange(complete)}>
      {reading ? H.stopReading : H.readIndexedTrades}
    </Button>
    {status && <p role="status" className="text-sm text-muted">{status}</p>}
    {complete && rows && <>
      <p className="text-xs text-muted">{H.indexedTradesComplete} {H.lastReadColumn} {checkedAt}</p>
      {rows.length > 0 && <p className="text-xs text-muted">{H.buyTotalsUnknown}</p>}
      <ExportCsvButton rows={rows} headers={headers} label={H.exportIndexedTrades} filenameLabel={H.indexedFile}
        toRow={row => [...row, from.toISOString(), through.toISOString(), checkedAt, H.indexedTradesComplete]} />
    </>}
  </div>;
}
