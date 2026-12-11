import { useMemo, useState } from "react";
import { Button } from "@/ui";
import { HISTORY as H } from "@/copy/history";
import { archivedOrderFields as fields, orderFileSourceFields as sourceFields, OrderRecordPicker,
  checkedFile, compareEarlierOrder, useEarlierOrderFile, type CheckedFile } from "./OrderFileDetails";
import { ExportCsvButton } from "@/components/common/ExportCsvButton";
import { snapshotKey } from "@/lib/indexer/tradeFile";
import type { ArchivedOrder } from "@/lib/indexer/orderEvidence";
import type { IndexedOrder } from "@/lib/indexer/types";
import { IndexedHistoryFields, IndexedHistoryList } from "./IndexedHistoryList";
import { NetworkRecordFinder } from "./NetworkRecordFinder";
import type { TradeSnapshotScope } from "./IndexedTradeList";
import type { IndexRangeRead } from "./TradeCsv";

type WalletRange = {
  genesis: string; account: string; from: Date; through: Date; indexed: IndexedOrder[] | null;
  indexRead?: Pick<IndexRangeRead, "height" | "checkedAt"> | null;
};
const exportHeaders = [...fields.map(field => field.label), ...sourceFields.map(field => field.label),
  H.archiveWallet, H.networkGenesis, H.rangeStart, H.rangeEnd, H.indexReadColumn, H.lastPageHeight, H.coverageColumn];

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
      return compareEarlierOrder(row, item);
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

export function WalletSnapshotOrders({ scope, withdrawn, ...range }: WalletRange & {
  scope: TradeSnapshotScope; withdrawn: ReadonlySet<string>;
}) {
  const [currentId, setCurrent] = useState("");
  const [priorId, setPrior] = useState("");
  const read = scope.reads.get(snapshotKey({ snapshotId: currentId }));
  const priorRead = scope.reads.get(snapshotKey({ snapshotId: priorId }));
  const revoked = withdrawn.has(currentId) || read?.anchor?.status === "revoked";
  const current = revoked ? undefined : checkedFile(currentId, read);
  const { prior, status: priorStatus, retryOutcome } = useEarlierOrderFile(current, priorId, priorRead, withdrawn, scope);
  const status = revoked ? H.revoked : read?.pending ? H.checkingOrderFile : read?.failed ? H.orderFileFailed :
    read?.anchor?.status === "disputed" ? H.snapshotDisputed : read?.anchor && !current ? H.emptyOrderFile : null;
  function readCurrent(id: string) {
    setCurrent(id);
    setPrior("");
    void scope.check({ snapshotId: id }, "file");
  }
  return <section className="order-history-controls mt-4 space-y-3">
    {scope.discover && <NetworkRecordFinder discover={scope.discover} withdrawn={withdrawn} reads={scope.reads} onRead={readCurrent} />}
    <OrderRecordPicker selected={currentId} onEdit={() => { setCurrent(""); setPrior(""); }}
      label={H.snapshotNumber} action={H.readFileOrders} pending={read?.pending ? currentId : undefined}
      onRead={readCurrent} />
    {status && <p role="status">{status}</p>}
    {current && <>
      {!retryOutcome && <OrderResults {...range} current={current} prior={prior} />}
      <OrderRecordPicker key={currentId} selected={priorId} onEdit={() => setPrior("")}
        label={H.earlierRecord} action={H.readEarlierTerms} before={currentId}
        pending={priorRead?.pending ? priorId : undefined} onRead={id => { setPrior(id); void scope.check({ snapshotId: id }, "file"); }} />
      {priorStatus && <p role="status">{priorStatus}</p>}
      {retryOutcome && <Button size="sm" variant="secondary" onClick={retryOutcome}>{H.retryOutcome}</Button>}
    </>}
  </section>;
}
