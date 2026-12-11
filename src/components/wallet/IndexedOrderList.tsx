import { HISTORY as H } from "@/copy/history";
import type { TradeSnapshotScope } from "./IndexedTradeList";
import { hasTradeFile, snapshotKey, type SnapshotRead } from "@/lib/indexer/tradeFile";
import { Button } from "@/ui";
import { ORDER_OPTIONS } from "@/copy/orderOptions";
import type { OrderReceipt } from "@/lib/indexer/orderEvidence";
import type { IndexedOrder } from "@/lib/indexer/types";
import { IndexedHistoryFields, IndexedHistoryList, type HistoryField } from "./IndexedHistoryList";

type ReceiptRow = { receipt?: OrderReceipt | null };
export type CheckedOrder = IndexedOrder & ReceiptRow & { check?: ReturnType<typeof orderFileCheck> };
const fileLabels = {
  matched: H.orderFileMatch, mismatch: H.orderFileMismatch, missing: H.orderFileMissing,
  "earlier-window": H.orderFileEarlier, refused: H.orderFileRefused,
};

function orderFileCheck(row: IndexedOrder, read?: SnapshotRead) {
  const anchor = read?.anchor;
  if (anchor && anchor.snapshotId !== row.snapshotId) return { label: row.revoked ? H.revoked : H.snapshotUnchecked };
  if (row.revoked || anchor?.status === "revoked") return { label: H.revoked, anchor: anchor?.status === "revoked" ? anchor : undefined };
  if (read?.pending) return { label: H.checkingOrderFile };
  if (read?.failed) return { label: H.orderFileFailed };
  if (!anchor) return { label: H.snapshotUnchecked };
  if (anchor.status === "disputed") return { label: H.snapshotDisputed, anchor };
  if (!hasTradeFile(anchor)) return { label: H.emptyOrderFile, anchor };
  if (!read?.file) return { label: H.snapshotUnchecked };
  const evidence = read.file.orderEvidence(row);
  return { label: fileLabels[evidence], anchor, receipt: evidence === "matched" ? read.file.orderReceipt(row) : null };
}

export function checkedOrder(row: IndexedOrder, read?: SnapshotRead): CheckedOrder {
  const check = orderFileCheck(row, read);
  return { ...row, check, receipt: check.receipt };
}

// Keep the labels and units in the order list and the CSV in step.
export const orderReceiptFields: HistoryField<ReceiptRow>[] = [
  { label: H.receivedCoin, value: row => row.receipt?.coin ?? null },
  { label: H.feeUnits, value: row => row.receipt?.fee ?? null },
  { label: H.grossUnits, value: row => row.receipt?.gross ?? null },
  { label: H.netUnits, value: row => row.receipt?.net ?? null },
];

export const orderRecordFields: HistoryField<CheckedOrder>[] = [
  { label: H.orderId, value: row => row.id },
  { label: H.dateColumn, value: row => new Date(row.tsMs).toISOString(), time: true },
  { label: H.market, value: row => row.market },
  { label: H.side, value: row => row.side === "buy" ? H.buy : H.sell },
  { label: ORDER_OPTIONS.type, value: row => ORDER_OPTIONS[row.type] },
  { label: H.unitPrice, value: row => row.price },
  { label: H.lots, value: row => row.lots },
  { label: H.filledLots, value: row => row.filledLots },
  { label: H.recordedOutcome, value: row => H.outcomes[row.outcome] },
  { label: H.orderReason, value: row => row.reason },
  { label: H.snapshot, value: row => row.snapshotId },
  { label: H.snapshotEvidence, live: true, value: row => row.check?.label ?? (row.revoked ? H.revoked : H.snapshotUnchecked) },
  { label: H.block, value: row => row.check?.anchor?.blockNumber ?? null },
  { label: H.finalizedHeight, value: row => row.check?.anchor?.finalizedHeight ?? null },
  { label: H.finalizedHash, value: row => row.check?.anchor?.finalizedHash ?? null },
  { label: H.orderFileRoot, value: row => row.check?.anchor?.outcomesRoot ?? null },
];
export const orderFields = [...orderRecordFields, ...orderReceiptFields];

export function IndexedOrderList({ rows, snapshotScope }: { rows: CheckedOrder[]; snapshotScope?: TradeSnapshotScope }) {
  return <IndexedHistoryList rows={rows} title={H.indexedOrders} newer={H.newerOrders} older={H.olderOrders}
    pageLabel={H.orderPage} renderRow={row => <>
      <IndexedHistoryFields fields={orderFields} row={row} />
      {snapshotScope && !row.revoked && <Button size="sm" variant="secondary" disabled={!!snapshotScope.reads.get(snapshotKey(row))?.pending}
        onClick={() => void snapshotScope.check({ snapshotId: row.snapshotId }, "file")}>{H.checkOrderFile}</Button>}
    </>} />;
}
