import { useEffect, useRef, useState, type ReactNode } from "react";
import { hasTradeFile, readTradeFile, sameFinalizedSnapshot, signedTrade, snapshotKey, type SnapshotRead, type SnapshotReads } from "@/lib/indexer/tradeFile";
import { Button } from "@/ui";
import { venueService } from "@orderbook/core/utils/orderbookService/venue/service";
import type { TradeSnapshotAnchor } from "@orderbook/core/utils/orderbookService/venue/chain";
import { HISTORY as H } from "@/copy/history";
import { fromAppTrade, mergeTrades } from "@/lib/indexer/merge";
import type { Trade } from "@orderbook/core/utils/orderbookService/types";
import type { WalletTradeLeg } from "@/lib/indexer/tradeReceipts";
import type { IndexedTrade } from "@/lib/indexer/types";
import { buyAmountNote, ReconciledTradeCsv, type TradeCsvRange } from "./TradeCsv";
import { IndexedHistoryFields, IndexedHistoryList, type HistoryField } from "./IndexedHistoryList";

const roleName = (leg: WalletTradeLeg) => leg.role === "maker" ? H.maker : H.taker;
const sideName = (leg: WalletTradeLeg) => leg.side === "sell" ? H.sell : H.buy;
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
];
const receiptFields: HistoryField<WalletTradeLeg>[] = [
  { label: H.role, value: roleName }, { label: H.side, value: sideName },
  { label: H.receivedCoin, value: leg => leg.coin }, { label: H.feeUnits, value: leg => leg.fee },
  { label: H.grossUnits, value: leg => leg.gross }, { label: H.netUnits, value: leg => leg.net },
];

type NetworkScope = { genesis: string; markWithdrawn: (id: string) => void };
export type TradeSnapshotScope = {
  reads: SnapshotReads;
  check: (fill: IndexedTrade, mode: "network" | "file") => Promise<void>;
};

// Both downloads and every visible receipt use the same observations for this range.
export function TradeSnapshotReads({ network, children }: {
  network?: NetworkScope; children: (scope?: TradeSnapshotScope) => ReactNode;
}) {
  const [reads, setReads] = useState<SnapshotReads>(new Map());
  const active = useRef(new Map<string, AbortController>());
  useEffect(() => {
    const requests = active.current;
    return () => { for (const request of requests.values()) request.abort(); };
  }, []);
  if (!network) return children();
  async function check(fill: IndexedTrade, mode: "network" | "file") {
    if (!network) return;
    const id = snapshotKey(fill);
    active.current.get(id)?.abort();
    const job = new AbortController();
    active.current.set(id, job);
    const show = (read: SnapshotRead) => {
      if (!job.signal.aborted) setReads(previous => new Map(previous).set(id, read));
    };
    show({ pending: mode });
    const target = { genesis: network.genesis, snapshotId: fill.snapshotId, blockNumber: fill.blockNumber };
    try {
      const venue = venueService();
      const anchor = mode === "file"
        ? await venue.tradeSnapshotAnchor(target, { archive: true })
        : await venue.tradeSnapshotAnchor(target);
      job.signal.throwIfAborted();
      if (anchor.status === "revoked") network.markWithdrawn(anchor.snapshotId);
      if (mode === "network" || !hasTradeFile(anchor)) return show({ anchor });
      const verified = await readTradeFile(anchor, job.signal);
      job.signal.throwIfAborted();
      const fresh = await venue.tradeSnapshotAnchor(target);
      job.signal.throwIfAborted();
      if (!sameFinalizedSnapshot(anchor, fresh)) return show({ failed: mode });
      if (fresh.status === "revoked") network.markWithdrawn(fresh.snapshotId);
      if (fresh.status !== "accepted") return show({ anchor: fresh });
      show({ anchor: fresh, file: { matchingBaseAmount: verified.matchingBaseAmount } });
    } catch {
      show({ failed: mode });
    } finally {
      if (active.current.get(id) === job) active.current.delete(id);
    }
  }
  return children({ reads, check });
}

const anchorFields: HistoryField<TradeSnapshotAnchor>[] = [
  { label: H.finalizedHash, value: anchor => anchor.finalizedHash },
  { label: H.finalizedHeight, value: anchor => anchor.finalizedHeight },
  { label: H.outcomesRoot, value: anchor => anchor.outcomesRoot },
];

function TradeSnapshotCheck({ fill, scope }: { fill: IndexedTrade; scope: TradeSnapshotScope }) {
  const read = scope.reads.get(snapshotKey(fill));
  const anchor = read?.anchor;
  const fileAction = (anchor && hasTradeFile(anchor)) || read?.failed === "file" || read?.pending === "file";
  return <div className="my-2">
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="secondary" disabled={!!read?.pending} onClick={() => void scope.check(fill, "network")}>
        {read?.pending === "network" ? H.checkingSnapshot : H.checkSnapshot}
      </Button>
      {fileAction && <Button size="sm" variant="secondary" disabled={!!read?.pending} onClick={() => void scope.check(fill, "file")}>
        {read?.pending === "file" ? H.checkingTradeFile : H.checkTradeFile}
      </Button>}
    </div>
    <div role="status" className="text-sm">
      {read?.failed && (read.failed === "file" ? H.tradeFileFailed : H.snapshotReadFailed)}
      {anchor && anchor.status !== "revoked" && <>
        <IndexedHistoryFields fields={anchorFields} row={anchor} />
        {anchor.status === "disputed" ? <p>{H.snapshotDisputed}</p> : !hasTradeFile(anchor) ? <p>{H.emptySnapshot}</p>
          : !read.file ? <p>{H.tradeFilePending}</p> : read.file.matchingBaseAmount(fill) === null && <p>{H.tradeFileMismatch}</p>}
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
  const fields: HistoryField<IndexedTrade>[] = [...fillFields, {
    label: H.snapshotEvidence, live: true, value: fill => fill.revoked ? H.revoked :
      signedTrade(fill, snapshotScope?.reads) ? H.tradeFileMatch : H.snapshotUnchecked,
  }];
  return <>
    {csvRange && <ReconciledTradeCsv reads={snapshotScope?.reads} fills={fills} receipts={receipts} range={csvRange} recent={recent?.trades ?? []} rejected={merged.rejected} />}
    <IndexedHistoryList rows={fills} title={recent ? H.tradesForDates : H.indexedTrades}
      newer={H.newerTrades} older={H.olderTrades} pageLabel={H.tradePage} renderRow={row => {
        if (row.source === "gateway") return <>
          <p className="mb-2 text-xs text-muted">{H.exchangeRecord}</p>
          {recent?.render(row.trade)}
        </>;
        return <>
          {recent && <p className="mb-2 text-xs text-muted">{H.indexRecord}</p>}
          <IndexedHistoryFields fields={fields} row={row.trade} />
          {snapshotScope && !row.trade.revoked && <TradeSnapshotCheck key={snapshotKey(row.trade)}
            fill={row.trade} scope={snapshotScope} />}
          {receipts.get(row.id)!.map(leg => <div key={leg.role} role="group" aria-label={roleName(leg)} className="mt-3 border-l-2 border-border pl-3">
            <IndexedHistoryFields fields={receiptFields} row={leg} />
            {leg.side === "buy" && <p className="mt-1 text-xs text-muted">{buyAmountNote(leg, H.buyReceiptsUnknown)}</p>}
          </div>)}
        </>;
      }} />
  </>;
}
