import { CANCEL_RECOVERY as R } from "@/copy/cancelRecovery";
import { DEVICE_TRADE } from "@/copy/deviceTrade";
import { deviceFailureProblem } from "@/lib/trade/deviceProblem";
import { TERMINAL as T } from "@/copy/terminal";
import { definiteOrderFailure, VenueError } from "@/venue/errors";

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
 * Tested without a query client or a chain.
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
    return { canCancel: false, reason: T.noNumber };
  }

  if (isTerminal(order.status)) {
    return {
      canCancel: false,
      // Names the status rather than saying "cannot cancel", because the two
      // reasons a button is disabled - already done, or we cannot tell - need
      // different responses from the user.
      reason: T.alreadyDone(String(order.status).trim().toLowerCase()),
    };
  }

  const pair = splitMarket(order.market);
  if (!pair) {
    return {
      canCancel: false,
      reason: T.noMarket,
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

/** Only typed outcomes can establish a refusal. Never display transport diagnostics. */
export const describeCancelError = (error: unknown): string => {
  if (!(error instanceof VenueError)) return T.cancelUnknown;
  const { status, kind, reason } = error;
  if (status === null) {
    // The journal shares reason codes for tab contention and a saved request,
    // and for a full journal and a failed write. Only match local deck values.
    if (kind === "invalid") {
      if (reason === "cancel_coordination") return R.noLocks;
      if (reason === "cancel_pending") return error.message === R.otherTab ? R.otherTab : T.checkSaved;
      if (reason === "cancel_storage") return error.message === R.full ? T.savedFull : R.storageHelp;
      if (reason === "cancel_stopped") return R.already;
      if (reason === "cancel_changed") return R.changed;
    }
    if ((kind === "config" && reason === "cancel_changed") ||
        (kind === "network" && reason === "cancel_storage") ||
        (kind === "malformed" && reason === "cancel_unknown")) return T.cancelUnresolved;
    // Reading the journal can fail while recording a reply after dispatch.
    if (kind === "config" && reason === "cancel_storage") return T.cancelReadFailed;
    return T.cancelUnknown;
  }
  if (status >= 500) return T.cancelUnknown;
  if (kind === "no_such_order" || (kind === "rejected" && reason === "OrderNotFound")) return T.cancelMissing;
  if (!definiteOrderFailure(kind)) return T.cancelUnknown;
  if (kind === "rate_limited") return T.cancelBusy;
  if (kind === "rejected" && reason === "NotOrderOwner") return T.cancelOwner;
  const device = deviceFailureProblem(error);
  if (device === "expired" || device === "wrongWallet") return DEVICE_TRADE.reason[device];
  return kind === "out_of_scope_market" || reason === "OutOfScopeMarket" ? T.bulkScopeRefused : T.bulkRefused;
};
