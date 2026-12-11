import { useMemo, useState } from "react";
import { HISTORY as H } from "@/copy/history";
import { ORDER_OPTIONS } from "@/copy/orderOptions";
import { ExportCsvButton } from "@/components/common/ExportCsvButton";
import { historyHeight } from "@/lib/account/removalHistory";
import { hasTradeFile, snapshotKey, type SnapshotRead } from "@/lib/indexer/tradeFile";
import type { ArchivedOrder } from "@/lib/indexer/orderEvidence";
import type { IndexedOrder } from "@/lib/indexer/types";
import { Button } from "@/ui";
import type { TradeSnapshotAnchor } from "@orderbook/core/utils/orderbookService/venue/chain";
import { IndexedHistoryFields, IndexedHistoryList, type HistoryField } from "./IndexedHistoryList";
import { NetworkRecordFinder } from "./NetworkRecordFinder";
import { orderReceiptFields } from "./IndexedOrderList";
import type { TradeSnapshotScope } from "./IndexedTradeList";
import type { IndexRangeRead } from "./TradeCsv";

type WalletRange = {
  genesis: string; account: string; from: Date; through: Date; indexed: IndexedOrder[] | null;
  indexRead?: Pick<IndexRangeRead, "height" | "checkedAt"> | null;
};
type ComparedOrder = ArchivedOrder & { comparison: string; termsAnchor?: TradeSnapshotAnchor };
const fields: HistoryField<ComparedOrder>[] = [
  { label: H.orderId, value: row => row.id },
  { label: H.indexComparison, value: row => row.comparison },
  { label: H.dateColumn, time: true, value: row => new Date(row.tsMs).toISOString() },
  { label: H.market, value: row => row.market },
  { label: H.side, value: row => row.side && (row.side === "buy" ? H.buy : H.sell) },
  { label: ORDER_OPTIONS.type, value: row => row.type && ORDER_OPTIONS[row.type] },
  { label: H.unitPrice, value: row => row.price }, { label: H.lots, value: row => row.lots },
  { label: H.filledLots, value: row => row.filledLots },
  { label: H.fileTradedLots, value: row => row.knownFilledLots },
  ...orderReceiptFields,
  { label: H.recordedOutcome, value: row => row.outcome && H.outcomes[row.outcome] },
  { label: H.orderReason, value: row => row.reason },
  { label: H.termsRecord, value: row => row.termsSnapshotId },
  { label: H.termsRoot, value: row => row.termsAnchor?.outcomesRoot ?? null },
  { label: H.termsHeight, value: row => row.termsAnchor?.finalizedHeight ?? null },
  { label: H.termsHash, value: row => row.termsAnchor?.finalizedHash ?? null },
];
const sourceFields: HistoryField<TradeSnapshotAnchor>[] = [
  { label: H.snapshot, value: a => a.snapshotId }, { label: H.block, value: a => a.blockNumber },
  { label: H.finalizedHeight, value: a => a.finalizedHeight }, { label: H.finalizedHash, value: a => a.finalizedHash },
  { label: H.orderFileRoot, value: a => a.outcomesRoot },
];
const exportHeaders = [...fields.map(field => field.label), ...sourceFields.map(field => field.label),
  H.archiveWallet, H.networkGenesis, H.rangeStart, H.rangeEnd, H.indexReadColumn, H.lastPageHeight, H.coverageColumn];

type CheckedFile = Required<Pick<SnapshotRead, "anchor" | "file">>;
function checkedFile(id: string, read?: SnapshotRead): CheckedFile | undefined {
  if (read?.anchor?.snapshotId === id && read.file && hasTradeFile(read.anchor)) return { anchor: read.anchor, file: read.file };
}

function OrderResults({ current, prior, account, from, through, indexed, indexRead, genesis }: WalletRange & {
  current: CheckedFile; prior?: CheckedFile;
}) {
  const { file, anchor } = current;
  const rows = useMemo(() => {
    const byId = indexed && new Map(indexed.map(row => [row.id, row]));
    function compare(row: ArchivedOrder) {
      if (!byId || !indexRead?.height) return H.indexUnavailable;
      if (BigInt(indexRead.height) < BigInt(anchor.blockNumber)) return H.indexBehindSnapshot;
      const item = byId.get(row.id);
      if (!item) return H.fileMissingIndex;
      if (item.snapshotId !== row.snapshotId) return H.indexOtherRecord;
      if (item.revoked) return H.revoked;
      const checked = file.orderEvidence(item);
      if (checked === "matched") return H.fileMatchesIndex;
      if (checked === "mismatch" || checked === "missing") return H.fileDiffersIndex;
      if (checked === "refused") return H.orderFileRefused;
      if (BigInt(item.filledLots) < BigInt(row.knownFilledLots)) return H.fileDiffersIndex;
      if (row.termsSnapshotId && (row.market !== item.market || row.side !== item.side || row.type !== item.type ||
          row.price !== item.price || row.lots !== item.lots || (row.filledLots !== null && row.filledLots !== item.filledLots))) return H.fileDiffersIndex;
      return row.termsSnapshotId && row.outcome && row.filledLots !== null ? H.fileMatchesIndex : H.partialOrderCheck;
    }
    return file.walletOrders(account, from.getTime(), through.getTime(), prior?.file).map(row => ({
      ...row, comparison: compare(row), termsAnchor: row.termsSnapshotId === anchor.snapshotId ? anchor :
        row.termsSnapshotId === prior?.anchor.snapshotId ? prior?.anchor : undefined,
    }));
  }, [file, anchor, prior?.file, prior?.anchor, account, from, through, indexed, indexRead?.height]);
  return <>
    <IndexedHistoryFields fields={sourceFields} row={anchor} />
    <p className="text-xs text-muted">{H.fileOrderScope} {H.fileOrderGaps}</p>
    {!rows.length && <p role="status">{H.noFileOrders}</p>}
    <IndexedHistoryList rows={rows} title={H.walletFileOrders} newer={H.newerOrders} older={H.olderOrders}
      pageLabel={H.orderPage} renderRow={row => <IndexedHistoryFields fields={fields} row={row} />} />
    <ExportCsvButton rows={rows} label={H.exportFileOrders} filenameLabel={H.walletFileOrders}
      headers={exportHeaders}
      toRow={row => [...fields.map(f => f.value(row)), ...sourceFields.map(f => f.value(anchor)), account, genesis,
        from.toISOString(), through.toISOString(), indexRead?.checkedAt, indexRead?.height, H.fileOrderGaps]} />
  </>;
}

function RecordPicker({ label, action, pending, before, onRead }: {
  label: string; action: string; pending: string | undefined; before?: string; onRead: (id: string) => void;
}) {
  const [number, setNumber] = useState("");
  const valid = historyHeight(number) && (before === undefined || BigInt(number) < BigInt(before)) && pending !== number;
  return <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
    event.preventDefault();
    if (valid) onRead(number);
  }}>
    <label className="grid min-w-0 gap-1 text-sm">{label}
      <input value={number} inputMode="numeric" onChange={event => setNumber(event.target.value)}
        className="min-w-0 rounded border border-border bg-surface px-2 py-1" />
    </label>
    <Button type="submit" size="sm" variant="secondary" disabled={!valid}>{action}</Button>
  </form>;
}

export function WalletSnapshotOrders({ scope, withdrawn, ...range }: WalletRange & {
  scope: TradeSnapshotScope; withdrawn: ReadonlySet<string>;
}) {
  const [currentId, setCurrent] = useState("");
  const [priorId, setPrior] = useState("");
  const read = scope.reads.get(snapshotKey({ snapshotId: currentId }));
  const priorRead = scope.reads.get(snapshotKey({ snapshotId: priorId }));
  const revoked = withdrawn.has(currentId) || read?.anchor?.status === "revoked";
  const priorRevoked = withdrawn.has(priorId) || priorRead?.anchor?.status === "revoked";
  const current = !revoked && checkedFile(currentId, read);
  const candidate = priorRevoked ? undefined : checkedFile(priorId, priorRead);
  // Each file was checked at a finalized head. Equal heights must identify the same head and vice versa.
  const prior = current && candidate && BigInt(candidate.anchor.blockNumber) <= BigInt(current.anchor.blockNumber) &&
    (candidate.anchor.finalizedHeight === current.anchor.finalizedHeight) ===
    (candidate.anchor.finalizedHash.toLowerCase() === current.anchor.finalizedHash.toLowerCase()) ? candidate : undefined;
  const status = revoked ? H.revoked : read?.pending ? H.checkingOrderFile : read?.failed ? H.orderFileFailed :
    read?.anchor?.status === "disputed" ? H.snapshotDisputed : read?.anchor && !current ? H.emptyOrderFile : null;
  const priorStatus = priorRevoked ? H.earlierWithdrawn : priorRead?.pending ? H.checkingOrderFile :
    priorId && !prior ? H.earlierUnavailable : null;
  function readCurrent(id: string) {
    setCurrent(id);
    setPrior("");
    void scope.check({ snapshotId: id }, "file");
  }
  return <section className="mt-4 space-y-3">
    {scope.discover && <NetworkRecordFinder discover={scope.discover} withdrawn={withdrawn} reads={scope.reads} onRead={readCurrent} />}
    <RecordPicker label={H.snapshotNumber} action={H.readFileOrders} pending={read?.pending ? currentId : undefined}
      onRead={readCurrent} />
    {status && <p role="status">{status}</p>}
    {current && <>
      <OrderResults {...range} current={current} prior={prior} />
      <RecordPicker key={currentId} label={H.earlierRecord} action={H.readEarlierTerms} before={currentId}
        pending={priorRead?.pending ? priorId : undefined} onRead={id => { setPrior(id); void scope.check({ snapshotId: id }, "file"); }} />
      {priorStatus && <p role="status">{priorStatus}</p>}
    </>}
  </section>;
}
