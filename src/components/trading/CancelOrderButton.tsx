import { useState } from "react";

import { useCancelOrder } from "@orderbook/core/hooks";

import {
  cancelEligibility,
  describeCancelError,
  type CancellableOrder,
} from "@/lib/orders/cancellable";

/**
 * Cancel one order.
 *
 * ONE component for every table that offers a cancel. Two cancel buttons that
 * disagree about what is cancellable is how one of them ends up wrong, and this
 * is the write that removes a user's live obligation - the failure mode is not
 * a broken screen, it is someone who believes an order is cancelled and finds
 * out otherwise when it fills.
 *
 * The eligibility rule and the error wording live in `@/lib/orders/cancellable`
 * and are tested there.
 */
export function CancelOrderButton({ order }: { order: CancellableOrder }) {
  const cancel = useCancelOrder();
  const [error, setError] = useState<string | null>(null);

  const eligible = cancelEligibility(order);

  return (
    <>
      <button
        type="button"
        disabled={!eligible.canCancel || cancel.isPending}
        // The tooltip carries the REASON. "Already filled" and "we cannot
        // identify this market" call for different responses from the user, so
        // a single disabled state that explains nothing is not enough.
        title={eligible.canCancel ? "Cancel this order" : eligible.reason}
        onClick={async () => {
          if (!eligible.canCancel) return;
          setError(null);
          try {
            await cancel.mutateAsync({
              orderId: eligible.orderId,
              base: eligible.base,
              quote: eligible.quote,
            });
          } catch (e) {
            // Never swallowed, and never replaced with a generic apology: the
            // engine's own words are the only thing that tells a user whether
            // the order is still live.
            setError(describeCancelError(e));
          }
        }}
        className="text-muted hover:text-down disabled:opacity-40 disabled:hover:text-muted underline underline-offset-2 text-xs"
      >
        {cancel.isPending ? "Cancelling…" : "Cancel"}
      </button>
      {error && (
        <span role="alert" className="block text-[11px] text-down mt-1">
          {error}
        </span>
      )}
    </>
  );
}
