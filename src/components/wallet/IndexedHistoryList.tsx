import { useId, useState, type ReactNode } from "react";
import { Button } from "@/ui";

export type HistoryField<T> = { label: string; value: (row: T) => string | null; time?: boolean; live?: boolean };

export function IndexedHistoryFields<T>({ row, fields }: { row: T; fields: HistoryField<T>[] }) {
  return <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
    {fields.map(field => {
      const value = field.value(row);
      if (value === null) return null;
      return <div key={field.label} className="min-w-0 [overflow-wrap:anywhere]">
        <dt className="text-xs text-muted">{field.label}</dt>
        <dd className="tabular-nums" aria-live={field.live ? "polite" : undefined}>{field.time
          ? <time dateTime={value}>{value.replace("T", " ").slice(0, -1)}</time>
          : value}</dd>
      </div>;
    })}
  </dl>;
}

type ListProps<T> = {
  rows: T[];
  title: string;
  newer: string;
  older: string;
  pageLabel: (start: number, end: number, total: number) => string;
  renderRow: (row: T) => ReactNode;
};
const PAGE_SIZE = 10;

export function IndexedHistoryList<T extends { id: string }>({ rows, title, newer, older, pageLabel, renderRow }: ListProps<T>) {
  const heading = useId();
  const [page, setPage] = useState(0);
  if (!rows.length) return null;
  const lastPage = Math.ceil(rows.length / PAGE_SIZE) - 1;
  const current = Math.min(page, lastPage);
  const start = current * PAGE_SIZE;
  const end = Math.min(start + PAGE_SIZE, rows.length);
  return <div className="mt-4 min-w-0">
    <h3 id={heading} className="font-semibold">{title}</h3>
    {lastPage > 0 && <div className="my-2 flex flex-wrap items-center gap-2">
      <Button size="sm" variant="secondary" disabled={current === 0} onClick={() => setPage(current - 1)}>{newer}</Button>
      <Button size="sm" variant="secondary" disabled={current === lastPage} onClick={() => setPage(current + 1)}>{older}</Button>
      <p role="status" className="text-sm text-muted">{pageLabel(start + 1, end, rows.length)}</p>
    </div>}
    <ul aria-labelledby={heading} className="divide-y divide-border">
      {rows.slice(start, end).map(row => <li key={row.id} className="py-3">{renderRow(row)}</li>)}
    </ul>
  </div>;
}
