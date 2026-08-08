/**
 * Is this market ready to render a trading terminal for?
 *
 * WHY: clicking "Pro" produced a black page. The Pro subtree mounts panels that
 * assume a resolved market - the order form reads `market.baseAsset.id` - while
 * the Simple view guards every access with `?.`. So Pro mounting before the
 * market list resolves, or against a market id that does not exist, throws and
 * unmounts the whole app.
 *
 * The fix is not more `?.` sprinkled through the panels. It is answering the
 * question ONCE, before rendering anything that depends on the answer, and
 * distinguishing the three cases that look identical from inside a component:
 *
 *   loading  - the list has not arrived. Say nothing yet.
 *   unknown  - the list arrived and this id is not in it. A real, nameable
 *              problem: a bad link, a delisted pair, or a misconfigured market.
 *   ready    - render the terminal.
 *
 * Collapsing "unknown" into "loading" is the trap: a spinner that never ends,
 * for a market that will never exist.
 *
 * Import-free so it is testable without React.
 */

export type MarketReadiness =
  | { state: "loading" }
  | { state: "unknown"; id: string }
  | { state: "ready" };

export type MarketLike = {
  id?: string | null;
  baseAsset?: { id?: string | null } | null;
  quoteAsset?: { id?: string | null } | null;
} | null | undefined;

/**
 * `isLoading` is passed separately rather than inferred from an empty list,
 * because an empty list is exactly what a FAILED markets read looks like -
 * the same conflation rule 3 exists to prevent.
 */
export const marketReadiness = (
  market: MarketLike,
  id: string,
  isLoading: boolean
): MarketReadiness => {
  if (market && market.baseAsset?.id && market.quoteAsset?.id) {
    return { state: "ready" };
  }

  // Still loading: only claim "unknown" once there is nothing left to wait for.
  if (isLoading) return { state: "loading" };

  // A market object that exists but has no assets is NOT ready. It happens with
  // a partially populated market entry, and it is precisely the shape that made
  // `market.baseAsset.id` throw - a truthy `market` that cannot answer the
  // question the order form asks of it.
  return { state: "unknown", id };
};

export const marketUnavailableMessage = (id: string): string =>
  `We could not find the market "${id}". It may have been delisted, or the link may be wrong.`;
