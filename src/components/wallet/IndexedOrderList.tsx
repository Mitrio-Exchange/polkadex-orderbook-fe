import { HISTORY as H } from "@/copy/history";
import { ORDER_OPTIONS } from "@/copy/orderOptions";
import type { IndexedOrder } from "@/lib/indexer/types";
import { IndexedHistoryFields, IndexedHistoryList, type HistoryField } from "./IndexedHistoryList";

// Keep the labels and units in the order list and the CSV in step.
export const orderFields: HistoryField<IndexedOrder>[] = [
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
  { label: H.snapshotEvidence, value: row => row.revoked ? H.revoked : H.snapshotUnchecked },
];

export function IndexedOrderList({ rows }: { rows: IndexedOrder[] }) {
  return <IndexedHistoryList rows={rows} title={H.indexedOrders} newer={H.newerOrders} older={H.olderOrders}
    pageLabel={H.orderPage} renderRow={row => <IndexedHistoryFields fields={orderFields} row={row} />} />;
}
