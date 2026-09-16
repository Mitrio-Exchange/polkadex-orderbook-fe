import { cancelEligibility, type CancellableOrder } from "./cancellable";

/**
 * Cancel-all, and the thing it must not pretend to be.
 *
 * `useCancelAllOrders` takes `{ market }`. It cancels the open orders in ONE
 * market, not every order the user holds. A button labelled "Cancel all" next to
 * a list that is showing one market is read as "cancel everything", and on a
 * trading screen that is a lie with money attached - learnings 4.2, confirm the
 * thing that happened rather than the thing you have a variable for.
 *
 * So the scope is computed here, the count is computed here, and the copy names
 * the market. If a caller ever needs a genuine cancel-everything it is N calls,
 * one per market, and that is a different story with a different confirmation.
 *
 * WHY NOT REUSE `cancellableCount` ALONE. That answers "how many of these could
 * be cancelled". This answers "how many will THIS action cancel", which is the
 * subset in one market. They agree only when the list is already single-market,
 * which is true on the trading page and false in Activity - and Activity is
 * exactly where someone would press it expecting the wider meaning.
 *
 * Import-free.
 */

export type CancelAllScope =
  /** Nothing to do. The control should not be offered. */
  | { kind: "nothing" }
  /** `count` orders in `market` would be cancelled by one call. */
  | { kind: "ready"; market: string; count: number }
  /**
   * Orders exist across several markets and no single market was named. One
   * call cannot serve this, so the caller must not offer one.
   */
  | { kind: "ambiguous"; markets: string[] };

/**
 * What a cancel-all would actually do.
 *
 * `market` is the market currently in view, when there is one. Pass null from a
 * screen that lists several - Activity does - and the result says so rather than
 * silently cancelling whichever market happened to be first.
 */
export const cancelAllScope = (
  orders: ReadonlyArray<CancellableOrder> | null | undefined,
  market: string | null | undefined
): CancelAllScope => {
  const open = (orders ?? []).filter((o) => cancelEligibility(o).canCancel);
  if (open.length === 0) return { kind: "nothing" };

  const markets = Array.from(
    new Set(open.map((o) => o.market).filter((m): m is string => typeof m === "string" && m.length > 0))
  );

  if (market) {
    const count = open.filter((o) => o.market === market).length;
    return count === 0 ? { kind: "nothing" } : { kind: "ready", market, count };
  }

  if (markets.length === 1) return { kind: "ready", market: markets[0], count: open.length };
  return { kind: "ambiguous", markets };
};

/**
 * The confirmation sentence.
 *
 * Names the count AND the market, because those are the two facts that decide
 * whether the user meant to press it. "Cancel all orders?" answers neither.
 *
 * Cancelling is irreversible in the sense that matters: the order loses its
 * place in the book and has to be replaced at whatever the price is then. That
 * is worth one sentence of friction, which is why this exists rather than the
 * action firing on click.
 */
export const cancelAllConfirm = (scope: CancelAllScope, marketLabel?: string): string | null => {
  if (scope.kind !== "ready") return null;
  const where = marketLabel && marketLabel.length > 0 ? marketLabel : scope.market;
  return scope.count === 1
    ? `Cancel your 1 open order on ${where}?`
    : `Cancel all ${scope.count} of your open orders on ${where}?`;
};

/**
 * The button label.
 *
 * Says the market, so the control cannot be mistaken for a global cancel while
 * sitting in a list that shows more than one.
 */
export const cancelAllLabel = (scope: CancelAllScope, marketLabel?: string): string | null => {
  if (scope.kind !== "ready") return null;
  const where = marketLabel && marketLabel.length > 0 ? marketLabel : scope.market;
  return `Cancel all on ${where}`;
};
