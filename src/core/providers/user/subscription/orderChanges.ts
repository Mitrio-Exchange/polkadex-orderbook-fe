/**
 * Which of the account's orders changed since the last look, for the notices.
 *
 * The venue's orders stream says WHEN the account's orders changed; GET /orders,
 * with its history of the account's newest orders, says WHAT they are now
 * (venue api.md §9, §12). A notice is owed for a row that is new, or whose
 * status or filled amount moved, against the rows seen the time before.
 *
 * The first look after subscribing is a baseline and announces nothing, so
 * opening the app never replays fills that happened while it was closed.
 *
 * Import-free.
 */

export type OrderState = {
  orderId: string;
  status: string;
  filledQuantity: string;
};

/** What each order looked like last time, by id. Null before the first look. */
export type OrderBaseline = ReadonlyMap<string, string> | null;

const stateOf = (o: OrderState): string => `${o.status}|${o.filledQuantity}`;

export const changedOrders = <T extends OrderState>(
  baseline: OrderBaseline,
  rows: readonly T[]
): { changed: T[]; baseline: Map<string, string> } => {
  const next = new Map(rows.map((o) => [o.orderId, stateOf(o)]));
  if (baseline === null) return { changed: [], baseline: next };
  return {
    changed: rows.filter((o) => baseline.get(o.orderId) !== stateOf(o)),
    baseline: next,
  };
};
