import { useState } from "react";
import type { TradeSnapshotPage } from "@orderbook/core/utils/orderbookService/venue/chain";
import { HISTORY as H } from "@/copy/history";
import { hasTradeFile, snapshotKey, type SnapshotReads } from "@/lib/indexer/tradeFile";
import { Button } from "@/ui";

type Props = {
  discover: (before?: string) => Promise<TradeSnapshotPage>;
  withdrawn: ReadonlySet<string>;
  reads?: SnapshotReads;
  onRead: (id: string) => void;
};

export function NetworkRecordFinder({ discover, withdrawn, reads, onRead }: Props) {
  const [page, setPage] = useState<TradeSnapshotPage>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<{ before?: string }>();
  async function search(before?: string) {
    setBusy(true);
    setPage(undefined);
    setFailed(undefined);
    try { setPage(await (before === undefined ? discover() : discover(before))); }
    catch { setFailed({ before }); }
    finally { setBusy(false); }
  }
  return <div role="group" aria-label={H.findRecords} className="min-w-0 space-y-2 text-sm [overflow-wrap:anywhere]">
    <Button variant="secondary" size="sm" disabled={busy} onClick={() => void search()}>{H.findRecords}</Button>
    {busy && <p role="status">{H.findingRecords}</p>}
    {failed && <><p role="status">{H.findRecordsFailed}</p>
      <Button size="sm" variant="secondary" onClick={() => void search(failed.before)}>{H.retryRecords}</Button></>}
    {page && <>
      <p role="status">{page.first && page.last ? H.recordRange(page.first, page.last) : H.noNetworkRecords}</p>
      <dl className="text-xs text-muted">
        <dt>{H.finalizedHeight}</dt><dd>{page.finalizedHeight}</dd>
        <dt>{H.finalizedHash}</dt><dd>{page.finalizedHash}</dd>
      </dl>
      {page.first && <p className="text-xs text-muted">{H.recordSearchScope}</p>}
      {page.first && !page.records.length && <p>{H.noRangeFiles}</p>}
      {page.records.map(found => {
        const id = found.snapshotId;
        const checked = reads?.get(snapshotKey({ snapshotId: id }))?.anchor;
        const anchor = checked && BigInt(checked.finalizedHeight) >= BigInt(found.finalizedHeight) ? checked : found;
        const reason = withdrawn.has(id) || anchor.status === "revoked" ? H.revoked : anchor.status === "disputed"
          ? H.snapshotDisputed : !hasTradeFile(anchor) ? H.emptyRecordFile : null;
        return reason ? <p key={id}>{H.recordLabel(id)}. {reason}</p> :
          <div key={id}><Button size="sm" variant="secondary" onClick={() => onRead(id)}>{H.readRecord(id)}</Button></div>;
      })}
      {page.last && page.last !== "1" && <Button size="sm" variant="secondary"
        onClick={() => void search(page.last!)}>{H.olderRecords}</Button>}
    </>}
  </div>;
}
