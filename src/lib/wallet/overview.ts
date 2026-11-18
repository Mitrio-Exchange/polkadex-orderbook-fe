/**
 * What the wallet overview shows, decided away from the rendering.
 *
 * THE POINT OF THE SCREEN (funds proposal, section 6)
 * Funding and Trading side by side, never in tabs. The entire difficulty of this
 * product is that a user has to hold both in their head at once and understand
 * that trading needs the second. A tab shows one and hides the other, which is
 * precisely backwards.
 *
 * WHAT THIS MODULE OWNS
 * Turning balance rows into two totals and a per-asset view, applying the "hide
 * zero balances" default, and - the part worth testing - never claiming a number
 * it does not have.
 *
 * Import-free apart from `isAbsent`, which is itself import-free.
 */

import { isAbsent } from "@/lib/trading/tickerDisplay";

export type RawBalance = {
  asset?: { id?: string; ticker?: string; name?: string } | null;
  /** Tradable, held off chain by the trading account. */
  free?: number | string | null;
  /** On chain, held by the funding account. */
  onChainBalance?: number | string | null;
  /** Committed to resting orders. */
  inOrders?: number | string | null;
} | null;

export type AssetRow = {
  id: string;
  ticker: string;
  name?: string;
  trading: number | null;
  funding: number | null;
  inOrders: number | null;
};

const numeric = (v: number | string | null | undefined): number | null =>
  isAbsent(v) ? null : typeof v === "string" ? parseFloat(v) : (v as number);

export const toAssetRow = (b: NonNullable<RawBalance>): AssetRow => ({
  id: String(b.asset?.id ?? b.asset?.ticker ?? ""),
  ticker: b.asset?.ticker || b.asset?.name || "?",
  name: b.asset?.name,
  trading: numeric(b.free),
  funding: numeric(b.onChainBalance),
  inOrders: numeric(b.inOrders),
});

/**
 * A row is "empty" only when we KNOW at least one balance and every holding is
 * zero.
 *
 * Two separate mistakes are guarded here, and the second one I made first.
 *
 * 1. A row whose figures are all unknown is NOT empty. Hiding it would assert
 *    the user holds none of that asset on the strength of a failed read -
 *    absent is not zero, the same rule as the ticker.
 *
 * 2. `inOrders` MUST NOT be what makes a row knowable. The first version of this
 *    asked "is every figure we have zero?" across all three columns, so a row
 *    with unknown balances and a known `inOrders: 0` was hidden - one zero, in
 *    the column that is not a balance, deciding that an asset with unreadable
 *    balances should disappear. "Hide zero balances" quietly became "hide
 *    balances we could not fetch".
 *
 * So knowability comes from the two BALANCE columns, while `inOrders` can still
 * keep a row visible: funds committed to a resting order are a holding, and a
 * row reading 0/0 with 5 in orders is not empty.
 */
export const isZeroRow = (row: AssetRow): boolean => {
  const balances = [row.trading, row.funding].filter(
    (v): v is number => v !== null
  );
  // Nothing readable to judge on. Show it rather than claim it is empty.
  if (balances.length === 0) return false;

  const holdings = [row.trading, row.funding, row.inOrders].filter(
    (v): v is number => v !== null
  );
  return holdings.every((v) => v === 0);
};

export const visibleRows = (rows: AssetRow[], hideZero: boolean): AssetRow[] =>
  hideZero ? rows.filter((r) => !isZeroRow(r)) : rows;

/**
 * Sum a column, or report that we cannot.
 *
 * Returns null when NO row has a figure, rather than 0. A total of zero and a
 * total we could not compute look identical on screen and mean opposite things.
 * The handover calls this out twice (1.4 and 1.5): a hardcoded `$0.00` is a
 * claim about someone's wealth.
 *
 * Rows with an unknown value are skipped rather than counted as zero, so a
 * partial read gives a partial total and `complete` says which it was.
 */
export const columnTotal = (
  rows: AssetRow[],
  column: "trading" | "funding"
): { value: number | null; complete: boolean; ticker?: string; mixed?: boolean } => {
  const values = rows.map((r) => r[column]);
  const known = values.filter((v): v is number => v !== null);

  if (known.length === 0) return { value: null, complete: false };
  const complete = known.length === values.length;

  // Unlike coins are never added up: with no prices, a sum of two coins is a number of nothing.
  const held = rows.filter((r) => r[column] !== null && r[column] !== 0);
  if (new Set(held.map((r) => r.id)).size > 1) return { value: null, complete, mixed: true };

  return { value: known.reduce((a, b) => a + b, 0), complete, ticker: held[0]?.ticker };
};

export type WalletOverviewState = "loading" | "failed" | "no-assets" | "ready";

/**
 * What the overview says before it says anything about money.
 *
 * Failure before emptiness, as everywhere else: "you have no assets" is a claim
 * about the user's holdings and may only be made when the read succeeded.
 */
export const overviewState = ({
  isLoading,
  isError,
  rowCount,
}: {
  isLoading: boolean;
  isError: boolean;
  rowCount: number;
}): WalletOverviewState => {
  if (isLoading) return "loading";
  if (isError) return "failed";
  if (!Number.isFinite(rowCount) || rowCount <= 0) return "no-assets";
  return "ready";
};
