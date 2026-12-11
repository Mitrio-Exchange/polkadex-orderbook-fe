import { useId, useState } from "react";
import { HISTORY as H } from "@/copy/history";
import { ORDER_OPTIONS } from "@/copy/orderOptions";
import type { IndexedOrder } from "@/lib/indexer/types";
import { Button } from "@/ui";

type OrderField = {
  label: string;
  value: (row: IndexedOrder) => string | null;
  time?: boolean;
};

// Keep the labels and units in the order list and the CSV in step.
export const orderFields: OrderField[] = [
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

const ORDERS_PER_PAGE = 10;

export function IndexedOrderList({ rows }: { rows: IndexedOrder[] }) {
  const heading = useId();
  const [page, setPage] = useState(0);
  if (!rows.length) return null;
  const lastPage = Math.ceil(rows.length / ORDERS_PER_PAGE) - 1;
  const current = Math.min(page, lastPage);
  const start = current * ORDERS_PER_PAGE;
  const end = Math.min(start + ORDERS_PER_PAGE, rows.length);

  return <div className="mt-4 min-w-0">
    <h3 id={heading} className="font-semibold">{H.indexedOrders}</h3>
    {lastPage > 0 && <div className="my-2 flex flex-wrap items-center gap-2">
      <Button size="sm" variant="secondary" disabled={current === 0} onClick={() => setPage(current - 1)}>{H.newerOrders}</Button>
      <Button size="sm" variant="secondary" disabled={current === lastPage} onClick={() => setPage(current + 1)}>{H.olderOrders}</Button>
      <p role="status" className="text-sm text-muted">{H.orderPage(start + 1, end, rows.length)}</p>
    </div>}
    <ul aria-labelledby={heading} className="divide-y divide-border">
      {rows.slice(start, end).map(row => <li key={row.id} className="py-3">
        <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {orderFields.map(field => {
            const value = field.value(row);
            if (value === null) return null;
            return <div key={field.label} className="min-w-0 [overflow-wrap:anywhere]">
              <dt className="text-xs text-muted">{field.label}</dt>
              <dd className="tabular-nums">{field.time
                ? <time dateTime={value}>{value.replace("T", " ").slice(0, -1)}</time>
                : value}</dd>
            </div>;
          })}
        </dl>
      </li>)}
    </ul>
  </div>;
}
