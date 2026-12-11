import { useMemo, useState } from "react";
import type { TradeSnapshotAnchor } from "@orderbook/core/utils/orderbookService/venue/chain";
import { ExportCsvButton } from "@/components/common/ExportCsvButton";
import { HISTORY as H } from "@/copy/history";
import { historyHeight } from "@/lib/account/removalHistory";
import type { ArchivedFill } from "@/lib/indexer/outcomes";
import { hasTradeFile, type SnapshotRead } from "@/lib/indexer/tradeFile";
import type { IndexedTrade } from "@/lib/indexer/types";
import { Button } from "@/ui";
import { IndexedHistoryFields, IndexedHistoryList, type HistoryField } from "./IndexedHistoryList";
import type { IndexRangeRead } from "./TradeCsv";
import { NetworkRecordFinder } from "./NetworkRecordFinder";
import type { TradeSnapshotScope } from "./IndexedTradeList";

type WalletRange = {
  genesis: string; account: string; from: Date; through: Date; indexed: IndexedTrade[] | null;
  indexRead?: Pick<IndexRangeRead, "height" | "checkedAt"> | null;
};
type ComparedFill = ArchivedFill & { comparison: string; role: string };
const fields: HistoryField<ComparedFill>[] = [
  { label: H.tradeId, value: row => row.id },
  { label: H.indexComparison, value: row => row.comparison },
  { label: H.dateColumn, time: true, value: row => new Date(row.tsMs).toISOString() },
  { label: H.market, value: row => row.market },
  { label: H.role, value: row => row.role },
  { label: H.makerAccount, value: row => row.maker },
  { label: H.takerAccount, value: row => row.taker },
  { label: H.makerSide, value: row => row.makerSide === "buy" ? H.buy : H.sell },
  { label: H.unitPrice, value: row => row.price },
  { label: H.lots, value: row => row.lots },
  { label: H.archiveBase, value: row => row.baseAmount },
  { label: H.quoteUnits, value: row => row.quoteAmount },
  { label: H.makerFee, value: row => row.makerFee },
  { label: H.takerFee, value: row => row.takerFee },
];
const evidenceFields: HistoryField<TradeSnapshotAnchor>[] = [
  { label: H.snapshot, value: anchor => anchor.snapshotId },
  { label: H.block, value: anchor => anchor.blockNumber },
  { label: H.finalizedHeight, value: anchor => anchor.finalizedHeight },
  { label: H.finalizedHash, value: anchor => anchor.finalizedHash },
  { label: H.outcomesRoot, value: anchor => anchor.outcomesRoot },
];

function CheckedWalletFile({ file, anchor, genesis, account, from, through, indexed, indexRead }: WalletRange & {
  file: NonNullable<SnapshotRead["file"]>; anchor: TradeSnapshotAnchor;
}) {
  const fromMs = from.getTime(), throughMs = through.getTime();
  const rows = useMemo(() => {
    const byId = indexed && new Map(indexed.map(row => [row.id, row]));
    const reached = indexRead?.height ? BigInt(indexRead.height) >= BigInt(anchor.blockNumber) : null;
    function compare(id: string) {
      if (!byId || reached === null) return H.indexUnavailable;
      if (!reached) return H.indexBehindSnapshot;
      const row = byId.get(id);
      if (!row) return H.fileMissingIndex;
      return file.matchingBaseAmount(row) === null ? H.fileDiffersIndex : H.fileMatchesIndex;
    }
    const fills = file.walletFills(account, fromMs, throughMs);
    return fills.map(fill => {
      const role = fill.maker === fill.taker ? H.bothSides : fill.maker === account ? H.maker : H.taker;
      return { ...fill, comparison: compare(fill.id), role };
    }).sort((a, b) => b.tsMs - a.tsMs);
  }, [account, fromMs, throughMs, indexed, file, indexRead?.height, anchor.blockNumber]);
  return <>
    <IndexedHistoryFields fields={evidenceFields} row={anchor} />
    {!rows.length && <p role="status">{H.walletFileEmpty}</p>}
    <IndexedHistoryList rows={rows} title={H.walletFileTrades} newer={H.newerTrades} older={H.olderTrades}
      pageLabel={H.tradePage} renderRow={row => <IndexedHistoryFields fields={fields} row={row} />} />
    <ExportCsvButton rows={rows} label={H.exportWalletFile} filenameLabel={H.walletFileTrades}
      headers={[...fields.map(field => field.label), ...evidenceFields.map(field => field.label), H.archiveWallet, H.networkGenesis, H.rangeStart, H.rangeEnd, H.indexReadColumn, H.lastPageHeight]}
      toRow={row => [...fields.map(field => field.value(row)), ...evidenceFields.map(field => field.value(anchor)),
        account, genesis, from.toISOString(), through.toISOString(), indexRead?.checkedAt, indexRead?.height]} />
  </>;
}

function manualStatus(read: SnapshotRead | undefined, revoked: boolean | undefined) {
  if (revoked) return H.revoked;
  if (read?.pending) return H.checkingTradeFile;
  if (read?.failed) return H.tradeFileFailed;
  if (read?.anchor?.status === "disputed") return H.snapshotDisputed;
  return read?.anchor && !hasTradeFile(read.anchor) ? H.emptySnapshot : null;
}

export function WalletSnapshotTrades({ scope, withdrawn, ...range }: WalletRange & {
  scope: TradeSnapshotScope; withdrawn: ReadonlySet<string>;
}) {
  const [number, setNumber] = useState("");
  const selected = scope.selected;
  const read = selected?.read;
  const anchor = read?.anchor;
  const revoked = selected && (withdrawn.has(selected.snapshotId) || anchor?.status === "revoked");
  const status = selected?.manual && manualStatus(read, revoked);
  return <section className="mt-4 space-y-3">
    {scope.discover && <NetworkRecordFinder discover={scope.discover} withdrawn={withdrawn} reads={scope.reads}
      onRead={id => void scope.check({ snapshotId: id }, "file")} />}
    <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
      event.preventDefault();
      if (historyHeight(number)) void scope.check({ snapshotId: number }, "file");
    }}>
      <label className="grid min-w-0 gap-1 text-sm">{H.snapshotNumber}
        <input value={number} inputMode="numeric" onChange={event => setNumber(event.target.value)}
          className="min-w-0 rounded border border-border bg-surface px-2 py-1" />
      </label>
      <Button type="submit" size="sm" variant="secondary" disabled={!historyHeight(number) || (selected?.snapshotId === number && !!read?.pending)}>
        {H.readWalletSnapshot}
      </Button>
    </form>
    {status && <p role="status">{status}</p>}
    {!revoked && anchor && hasTradeFile(anchor) && read?.file && <CheckedWalletFile {...range} anchor={anchor} file={read.file} />}
  </section>;
}
