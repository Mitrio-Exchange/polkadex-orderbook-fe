/**
 * Turning a list of rows into a CSV file a spreadsheet will open correctly and
 * safely.
 *
 * THE UNGLAMOROUS HALF: ESCAPING. A field containing a comma, a quote or a
 * newline has to be quoted, and quotes inside it doubled. Market names and
 * statuses arrive from the engine and nothing stops them containing any of
 * those, so the naive `values.join(",")` produces a file that silently shifts
 * every column after the offending field. A trade history with the price in the
 * status column is worse than no export, because the user does not know to
 * distrust it.
 *
 * THE HALF PEOPLE MISS: CSV INJECTION. Excel, LibreOffice and Google Sheets
 * treat a cell starting with `=`, `+`, `-` or `@` as a FORMULA. A field reading
 * `=HYPERLINK(<attacker url>,"click")` becomes a live link in the recipient's
 * spreadsheet, and `=cmd|...` has historically been worse than that.
 *
 * The example is written without a real URL on purpose: check-hardcoded-network
 * scans this file and a URL-shaped string in a comment fails it, correctly. A
 * guard that cannot tell a comment from a config value is the right trade here.
 *
 * Every string in this file's output comes from a backend we do not fully
 * control, and the file is designed to be opened in a spreadsheet and often
 * forwarded to an accountant. So dangerous leading characters get a `'` prefix,
 * which spreadsheets read as "this is text" and which is the standard mitigation.
 *
 * WHY NOT A LIBRARY. This is forty lines and the app already ships enough. The
 * risk in CSV is not complexity, it is that the naive version looks like it
 * works on the data you happened to try.
 *
 * Import-free.
 */

import { BRAND } from "@/config/brand";

/** Characters a spreadsheet treats as the start of a formula. */
const FORMULA_LEAD = ["=", "+", "-", "@", "\t", "\r"];

/**
 * One field, escaped for CSV and defanged for spreadsheets.
 *
 * Order matters: neutralise the formula FIRST, then quote. Doing it the other
 * way puts the prefix inside the quotes of an already-quoted field, which is
 * still correct but harder to read when someone inspects the raw file.
 */
export const csvField = (value: unknown): string => {
  if (value === null || value === undefined) return "";

  let s = typeof value === "string" ? value : String(value);

  // NaN and Infinity are not numbers a spreadsheet should show as numbers, and
  // "NaN" in a price column is the kind of thing people screenshot.
  if (typeof value === "number" && !Number.isFinite(value)) return "";

  if (s.length > 0 && FORMULA_LEAD.includes(s[0])) s = `'${s}`;

  const mustQuote = /[",\n\r]/.test(s);
  if (mustQuote) s = `"${s.replace(/"/g, '""')}"`;

  return s;
};

/**
 * A CSV document.
 *
 * CRLF line endings, because that is what RFC 4180 says and what Excel on
 * Windows expects; every other tool accepts it.
 */
export const toCsv = (
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<unknown>>
): string =>
  [headers, ...rows].map((r) => r.map(csvField).join(",")).join("\r\n");

/**
 * A filename that sorts chronologically and says what it contains.
 *
 * ISO date first so a folder of these orders itself, and no colons, because
 * Windows refuses them in filenames and the failure is a silent non-download.
 */
/** Lower case, runs of anything else as one hyphen, no hyphen at either end. */
export const fileSlug = (text: string): string =>
  text.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/**
 * The product part of every export's name, from the brand config.
 *
 * It was a retired brand name typed as a literal, which the brand guard missed
 * because it matched case-sensitively (review 2026-11-18, story A1). From
 * `BRAND.wordmark`, so the next rename renames the files too.
 */
export const CSV_PREFIX = fileSlug(BRAND.wordmark) || fileSlug(BRAND.shortName) || "export";

export const csvFilename = (what: string, now: Date = new Date()): string => {
  const safe = fileSlug(what);
  // Colons out, because Windows refuses them in filenames and the failure is a
  // silent non-download. Replaced with hyphens rather than removed, so the time
  // stays readable and matches the hyphens already in the date - my first
  // version stripped only the colons and produced "2026-09-15T164531", which is
  // two formats in one string.
  const stamp = now.toISOString().slice(0, 19).replace(/:/g, "-");
  return `${CSV_PREFIX}-${safe || "export"}-${stamp}Z.csv`;
};

/**
 * Whether there is anything worth exporting.
 *
 * A button that downloads an empty file with only headers is the "does nothing"
 * defect in disguise: it responds, produces a file, and the file is useless. The
 * caller renders nothing when this is false.
 */
export const hasRows = (rows: ReadonlyArray<unknown> | null | undefined): boolean =>
  Array.isArray(rows) && rows.length > 0;
