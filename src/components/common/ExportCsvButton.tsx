import { SHELL } from "@/copy/shell";
import { Button } from "@/ui";
import { toCsv, csvFilename, hasRows } from "@/lib/export/csv";

/**
 * Download what is on screen as a CSV.
 *
 * EXPORTS WHAT THE USER IS LOOKING AT, not the whole dataset. The caller passes
 * the same rows the table is rendering, so a filtered or paged view exports the
 * filtered or paged thing. An export that quietly returns more than the screen
 * shows is the same class of surprise as a cancel-all that cancels one market:
 * the control's scope has to match its context.
 *
 * RENDERS NOTHING WHEN THERE IS NOTHING. A button that produces a headers-only
 * file responds, downloads, and gives the user nothing to open - which reads as
 * broken rather than as empty. The list already has an empty state saying so.
 *
 * The object URL is revoked immediately after the click. Browsers hold the blob
 * for the lifetime of the document otherwise, and a trade history is not small.
 */
export function ExportCsvButton<T>({
  rows,
  headers,
  toRow,
  label,
  filenameLabel,
}: {
  rows: ReadonlyArray<T> | null | undefined;
  headers: readonly string[];
  /** One row of the file from one row of the table. Same order as `headers`. */
  toRow: (row: T) => ReadonlyArray<unknown>;
  label?: string;
  /** Goes into the filename, e.g. "trade history". */
  filenameLabel: string;
}) {
  if (!hasRows(rows)) return null;

  const download = () => {
    const csv = toCsv(headers, (rows ?? []).map(toRow));
    // A BOM, so Excel opens UTF-8 correctly. Without it a market name with a
    // non-ASCII character arrives mojibake, and the user blames the exchange.
    const blob = new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = csvFilename(filenameLabel);
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Button className="history-csv" variant="secondary" size="sm" onClick={download}>
      {label ?? SHELL.exportCsv}
    </Button>
  );
}
