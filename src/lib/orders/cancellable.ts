/**
 * Which orders can be cancelled, and what to say when one cannot.
 *
 * WHY THIS IS A MODULE AND NOT AN `if` IN A ROW
 * Cancel is the first write MM ships that removes a live obligation. The
 * failure mode is not a broken screen - it is a user who believes an order is
 * cancelled when it is not, and finds out when it fills. So the rule about what
 * is cancellable lives in one tested place rather than being re-derived in each
 * table that grows a cancel button.
 *
 * Import-free, so it can be tested without a query client or a chain.
 */

/**
 * The fields a cancel actually needs.
 *
 * `useCancelOrder` takes `{ orderId, base, quote }`. An order row that cannot
 * supply all three cannot be cancelled, and the honest response is to disable
 * the control rather than to render a button that throws when pressed.
 */
export type CancellableOrder = {
  orderId?: string | null;
  /** Market id, from which base and quote are derived. e.g. "PDEX-2". */
  market?: string | null;
  status?: string | null;
};

export type CancelEligibility =
  | { canCancel: true; orderId: string; base: string; quote: string }
  | { canCancel: false; reason: string };

/**
 * Statuses that are already terminal.
 *
 * Cancelling a filled order is not merely useless - the request fails at the
 * engine, and a failure the user did not need to see teaches them that failures
 * here are normal. Compared case-insensitively because the engine and the
 * GraphQL layer have disagreed about casing before.
 */
const TERMINAL = ["filled", "cancelled", "canceled", "closed", "rejected"];

const isTerminal = (status?: string | null): boolean =>
  typeof status === "string" && TERMINAL.includes(status.trim().toLowerCase());

/**
 * Split a market id into base and quote.
 *
 * Market ids on this backend are `BASE-QUOTE` where each side may be a numeric
 * asset id rather than a ticker ("PDEX-2"). Deliberately does NOT try to
 * prettify either side: `useCancelOrder` maps PDEX itself and expects the raw
 * identifiers. Guessing here is how a cancel goes to the wrong pair.
 */
export const splitMarket = (
  market?: string | null
): { base: string; quote: string } | null => {
  if (typeof market !== "string") return null;
  const parts = market.split("-");
  if (parts.length !== 2) return null;
  const [base, quote] = parts.map((p) => p.trim());
  if (!base || !quote) return null;
  return { base, quote };
};

export const cancelEligibility = (order: CancellableOrder): CancelEligibility => {
  if (!order.orderId) {
    return { canCancel: false, reason: "This order has no id yet." };
  }

  if (isTerminal(order.status)) {
    return {
      canCancel: false,
      // Names the status rather than saying "cannot cancel", because the two
      // reasons a button is disabled - already done, or we cannot tell - need
      // different responses from the user.
      reason: `Already ${String(order.status).toLowerCase()}.`,
    };
  }

  const pair = splitMarket(order.market);
  if (!pair) {
    return {
      canCancel: false,
      reason: "Could not identify this order's market.",
    };
  }

  return {
    canCancel: true,
    orderId: order.orderId,
    base: pair.base,
    quote: pair.quote,
  };
};

/**
 * How many of a list are cancellable - what "Cancel all" would actually do.
 *
 * A "Cancel all" that silently skips half the rows is worse than one that says
 * how many it will act on.
 */
export const cancellableCount = (orders: CancellableOrder[]): number =>
  orders.filter((o) => cancelEligibility(o).canCancel).length;

/**
 * The message for a failed cancel.
 *
 * ALWAYS returns something non-empty, so a caller can report unconditionally
 * rather than writing `error?.message || "something went wrong"` at each site
 * and getting it subtly different each time.
 *
 * The engine's own words come first. Rule 5: a write path reports what actually
 * happened, and on a cancel the engine's reason is the only thing that tells a
 * user whether their order is still live.
 */
export const describeCancelError = (error: unknown): string => {
  if (typeof error === "string" && error.trim()) return error.trim();

  if (error instanceof Error && error.message.trim()) return error.message.trim();

  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof (error as { message: unknown }).message === "string" &&
    (error as { message: string }).message.trim()
  ) {
    return (error as { message: string }).message.trim();
  }

  // Deliberately not "Something went wrong". On a cancel the user's next
  // question is "is my order still open", and the answer is that we do not
  // know - so say that rather than implying the order is gone.
  return "The cancel could not be confirmed. Check your open orders before retrying.";
};
