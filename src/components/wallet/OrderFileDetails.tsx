import { useLayoutEffect, useRef, useState } from "react";
import { HISTORY as H } from "@/copy/history";
import { ORDER_OPTIONS } from "@/copy/orderOptions";
import { historyHeight } from "@/lib/account/removalHistory";
import { hasTradeFile, type SnapshotRead } from "@/lib/indexer/tradeFile";
import type { ArchivedOrder } from "@/lib/indexer/orderEvidence";
import type { IndexedOrder } from "@/lib/indexer/types";
import type { TradeSnapshotAnchor } from "@orderbook/core/utils/orderbookService/venue/chain";
import { Button } from "@/ui";
import type { TradeSnapshotScope } from "./IndexedTradeList";
import type { HistoryField } from "./IndexedHistoryList";
import { orderReceiptFields } from "./IndexedOrderList";

type ComparedOrder = ArchivedOrder & { comparison: string; termsAnchor?: TradeSnapshotAnchor };
export const archivedOrderFields: HistoryField<ComparedOrder>[] = [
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
export const orderFileSourceFields: HistoryField<TradeSnapshotAnchor>[] = [
  { label: H.snapshot, value: a => a.snapshotId }, { label: H.block, value: a => a.blockNumber },
  { label: H.finalizedHeight, value: a => a.finalizedHeight }, { label: H.finalizedHash, value: a => a.finalizedHash },
  { label: H.orderFileRoot, value: a => a.outcomesRoot },
];
export type CheckedFile = Required<Pick<SnapshotRead, "anchor" | "file">>;
export function checkedFile(id: string, read?: SnapshotRead): CheckedFile | undefined {
  if (read?.anchor?.snapshotId === id && read.file && hasTradeFile(read.anchor)) return { anchor: read.anchor, file: read.file };
}

function earlierOrderFile(current: CheckedFile | undefined, id: string, read: SnapshotRead | undefined, withdrawn: ReadonlySet<string>) {
  if (!id) return {};
  if (withdrawn.has(id) || read?.anchor?.status === "revoked") return { status: H.earlierWithdrawn };
  if (read?.pending) return { status: H.checkingOrderFile };
  const candidate = checkedFile(id, read);
  if (current && candidate && BigInt(id) < BigInt(current.anchor.snapshotId) &&
      BigInt(candidate.anchor.blockNumber) <= BigInt(current.anchor.blockNumber)) {
    const sameHeight = candidate.anchor.finalizedHeight === current.anchor.finalizedHeight;
    const sameHash = candidate.anchor.finalizedHash.toLowerCase() === current.anchor.finalizedHash.toLowerCase();
    if (sameHeight === sameHash) return { prior: candidate };
  }
  return { status: H.earlierUnavailable };
}

// Terms read at a later finalized height can outlive a withdrawn outcome. Confirm the outcome
// once for this pair, even if the refreshed node still reports the older observation.
export function useEarlierOrderFile(current: CheckedFile | undefined, id: string, read: SnapshotRead | undefined,
  withdrawn: ReadonlySet<string>, scope: TradeSnapshotScope) {
  const { prior, status } = earlierOrderFile(current, id, read, withdrawn);
  const needsConfirmation = Boolean(prior && current &&
    BigInt(prior.anchor.finalizedHeight) > BigInt(current.anchor.finalizedHeight));
  const currentId = current?.anchor.snapshotId;
  const attempted = useRef<{ currentId: string; read: SnapshotRead }>();
  useLayoutEffect(() => {
    if (!needsConfirmation || !currentId || !read) return;
    if (attempted.current?.currentId === currentId && attempted.current.read === read) return;
    attempted.current = { currentId, read };
    void scope.check({ snapshotId: currentId }, "file");
  }, [needsConfirmation, currentId, read, scope]);
  const retryOutcome = needsConfirmation && currentId ? () => scope.check({ snapshotId: currentId }, "file") : undefined;
  return { prior: needsConfirmation ? undefined : prior,
    status: needsConfirmation ? H.earlierUnavailable : status, retryOutcome };
}

export function compareEarlierOrder(row: ArchivedOrder, item: IndexedOrder) {
  if (BigInt(item.filledLots) < BigInt(row.knownFilledLots)) return H.fileDiffersIndex;
  if (row.termsSnapshotId && (row.market !== item.market || row.side !== item.side || row.type !== item.type ||
      row.price !== item.price || row.lots !== item.lots || (row.filledLots !== null && row.filledLots !== item.filledLots))) return H.fileDiffersIndex;
  return row.termsSnapshotId && row.outcome && row.filledLots !== null ? H.fileMatchesIndex : H.partialOrderCheck;
}

export function OrderRecordPicker({ label, action, selected, pending, before, onRead, onEdit }: {
  selected: string; onEdit: () => void;
  label: string; action: string; pending: string | undefined; before?: string; onRead: (id: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const number = selected || draft;
  const valid = historyHeight(number) && (before === undefined || BigInt(number) < BigInt(before)) && pending !== number;
  return <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
    event.preventDefault();
    if (valid) onRead(number);
  }}>
    <label className="grid min-w-0 gap-1 text-sm">{label}
      <input value={number} inputMode="numeric" onChange={event => { setDraft(event.target.value); onEdit(); }}
        className="min-w-0 rounded border border-border bg-surface px-2 py-1" />
    </label>
    <Button type="submit" size="sm" variant="secondary" disabled={!valid}>{action}</Button>
  </form>;
}
