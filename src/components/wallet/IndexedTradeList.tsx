import { useEffect, useRef, useState, type ReactNode } from "react";
import { hasTradeFile, readTradeFile, sameFinalizedSnapshot, snapshotKey, type SnapshotRead, type SnapshotReads } from "@/lib/indexer/tradeFile";
import { Button } from "@/ui";
import { venueService } from "@orderbook/core/utils/orderbookService/venue/service";
import type { TradeSnapshotAnchor, TradeSnapshotPage, TradeSnapshotTarget } from "@orderbook/core/utils/orderbookService/venue/chain";
import { HISTORY as H } from "@/copy/history";
import { fromAppTrade, mergeTrades } from "@/lib/indexer/merge";
import type { Trade } from "@orderbook/core/utils/orderbookService/types";
import type { WalletTradeLeg } from "@/lib/indexer/tradeReceipts";
import type { IndexedTrade } from "@/lib/indexer/types";
import { buyAmountNote, ReconciledTradeCsv, tradeNetworkRecord, type TradeCsvRange } from "./TradeCsv";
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

type SnapshotReference = Omit<TradeSnapshotTarget, "genesis">;
type NetworkScope = { genesis: string; withdrawn: ReadonlySet<string>; markWithdrawn: (id: string) => void };
export type TradeSnapshotScope = {
  reads: SnapshotReads;
  discover?: (before?: string) => Promise<TradeSnapshotPage>;
  selected?: { snapshotId: string; manual: boolean; read?: SnapshotRead };
  check: (fill: SnapshotReference, mode: "network" | "file") => Promise<void>;
};

// Both downloads and every visible receipt use the same observations for this range.
export function TradeSnapshotReads({ network, children }: {
  network?: NetworkScope; children: (scope?: TradeSnapshotScope) => ReactNode;
}) {
  const [selection, setSelection] = useState<{ snapshotId: string; manual: boolean }>();
  const [reads, setReads] = useState<SnapshotReads>(new Map());
  // A pending or failed retry clears the displayed result. Its next read still has to follow the last valid block.
  const lastSearch = useRef<Pick<TradeSnapshotPage, "finalizedHash" | "finalizedHeight">>();
  const lastAnchor = useRef(new Map<string, TradeSnapshotAnchor>());
  const active = useRef(new Map<string, AbortController>());
  useEffect(() => {
    const requests = active.current;
    return () => { for (const request of requests.values()) request.abort(); };
  }, []);
  if (!network) return children();
  function storeRead(id: string, read: SnapshotRead, blockNumber?: string) {
    const key = snapshotKey(read.anchor ?? { snapshotId: id, blockNumber: blockNumber ?? lastAnchor.current.get(id)?.blockNumber });
    setReads(previous => {
      const next = new Map(previous);
      for (const other of next.keys()) if (other.startsWith(id + "/")) next.delete(other);
      next.set(snapshotKey({ snapshotId: id }), read);
      return next.set(key, read);
    });
  }
  async function discover(before?: string) {
    if (!network) throw new Error("Missing venue network");
    const job = new AbortController();
    active.current.get("discovery")?.abort();
    active.current.set("discovery", job);
    try {
      const target = before === undefined ? { genesis: network.genesis } : { genesis: network.genesis, before };
      const page = await venueService().tradeSnapshotPage(target);
      job.signal.throwIfAborted();
      const previousPage = lastSearch.current;
      const headConflict = previousPage && (BigInt(page.finalizedHeight) < BigInt(previousPage.finalizedHeight) ||
        (page.finalizedHeight === previousPage.finalizedHeight) !==
        (page.finalizedHash.toLowerCase() === previousPage.finalizedHash.toLowerCase()));
      let recordConflict = false;
      for (const anchor of page.records) {
        const id = anchor.snapshotId;
        const previous = lastAnchor.current.get(id);
        if (previous && !sameFinalizedSnapshot(previous, anchor)) {
          recordConflict = true;
          if (BigInt(anchor.finalizedHeight) >= BigInt(previous.finalizedHeight)) {
            active.current.get(id)?.abort();
            storeRead(id, { failed: "file" });
          }
          continue;
        }
        if (headConflict) continue;
        lastAnchor.current.set(id, anchor);
        if (anchor.status === "revoked") network.markWithdrawn(id);
        if (anchor.status !== "accepted") {
          active.current.get(id)?.abort();
          storeRead(id, { anchor });
        }
      }
      if (headConflict) throw new Error("Conflicting finalized head");
      lastSearch.current = { finalizedHeight: page.finalizedHeight, finalizedHash: page.finalizedHash };
      if (recordConflict) throw new Error("Conflicting finalized record");
      return page;
    } finally {
      if (active.current.get("discovery") === job) active.current.delete("discovery");
    }
  }
  async function check(fill: SnapshotReference, mode: "network" | "file") {
    if (!network) return;
    const id = fill.snapshotId;
    if (mode === "file") setSelection({ snapshotId: id, manual: fill.blockNumber === undefined });
    else setSelection(previous => previous?.snapshotId === id ? undefined : previous);
    active.current.get(id)?.abort();
    if (network.withdrawn.has(id)) return;
    const job = new AbortController();
    active.current.set(id, job);
    const show = (read: SnapshotRead) => {
      if (!job.signal.aborted) storeRead(id, read, fill.blockNumber);
    };
    show({ pending: mode });
    const target = { genesis: network.genesis, snapshotId: fill.snapshotId, blockNumber: fill.blockNumber };
    const observe = (anchor: TradeSnapshotAnchor) => {
      job.signal.throwIfAborted();
      const previous = lastAnchor.current.get(id);
      if (previous && !sameFinalizedSnapshot(previous, anchor)) throw new Error("Conflicting finalized snapshot");
      lastAnchor.current.set(id, anchor);
      if (anchor.status === "revoked") network.markWithdrawn(anchor.snapshotId);
    };
    try {
      const venue = venueService();
      const anchor = mode === "file"
        ? await venue.tradeSnapshotAnchor(target, { archive: true })
        : await venue.tradeSnapshotAnchor(target);
      observe(anchor);
      if (mode === "network" || !hasTradeFile(anchor)) return show({ anchor });
      const verified = await readTradeFile(anchor, job.signal);
      job.signal.throwIfAborted();
      const fresh = await venue.tradeSnapshotAnchor({ ...target, blockNumber: anchor.blockNumber });
      observe(fresh);
      if (fresh.status !== "accepted") return show({ anchor: fresh });
      // Retain the projections across reads, without keeping every decoded record in the UI cache.
      const { records: _records, matchesTrade: _matchesTrade, ...file } = verified;
      show({ anchor: fresh, file });
    } catch {
      show({ failed: mode });
    } finally {
      if (active.current.get(id) === job) active.current.delete(id);
    }
  }
  const selected = selection && { ...selection, read: reads.get(snapshotKey(selection)) };
  return children({ reads, check, discover, selected });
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
  return <div className="my-2 flex flex-wrap gap-2">
    <Button size="sm" variant="secondary" disabled={!!read?.pending} onClick={() => void scope.check(fill, "network")}>
      {read?.pending === "network" ? H.checkingSnapshot : H.checkSnapshot}
    </Button>
    {fileAction && <Button size="sm" variant="secondary" disabled={!!read?.pending} onClick={() => void scope.check(fill, "file")}>
      {read?.pending === "file" ? H.checkingTradeFile : H.checkTradeFile}
    </Button>}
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
    {csvRange && <ReconciledTradeCsv reads={snapshotScope?.reads} fills={fills} receipts={receipts} range={csvRange} recent={recent?.trades ?? []} rejected={merged.rejected} />}
    <IndexedHistoryList rows={fills} title={recent ? H.tradesForDates : H.indexedTrades}
      newer={H.newerTrades} older={H.olderTrades} pageLabel={H.tradePage} renderRow={row => {
        if (row.source === "gateway") return <>
          <p className="mb-2 text-xs text-muted">{H.exchangeRecord}</p>
          {recent?.render(row.trade)}
        </>;
        const evidence = tradeNetworkRecord(row.trade, snapshotScope?.reads);
        const fields: HistoryField<IndexedTrade>[] = [...fillFields, {
          label: H.snapshotEvidence, live: true, value: () => evidence.label,
        }];
        return <>
          {recent && <p className="mb-2 text-xs text-muted">{H.indexRecord}</p>}
          <IndexedHistoryFields fields={fields} row={row.trade} />
          {snapshotScope && !row.trade.revoked && <TradeSnapshotCheck key={snapshotKey(row.trade)}
            fill={row.trade} scope={snapshotScope} />}
          {evidence.anchor && <IndexedHistoryFields fields={anchorFields} row={evidence.anchor} />}
          {receipts.get(row.id)!.map(leg => <div key={leg.role} role="group" aria-label={roleName(leg)} className="mt-3 border-l-2 border-border pl-3">
            <IndexedHistoryFields fields={receiptFields} row={leg} />
            {leg.side === "buy" && <p className="mt-1 text-xs text-muted">{buyAmountNote(leg, H.buyReceiptsUnknown)}</p>}
          </div>)}
        </>;
      }} />
  </>;
}
