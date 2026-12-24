import { useId, useState } from "react";

import { TERMINAL } from "@/copy/terminal";
import { useCancelOrder } from "@orderbook/core/hooks";

import {
  cancelEligibility,
  describeCancelError,
  type CancellableOrder,
} from "@/lib/orders/cancellable";
import { useSigningGate } from "@/lib/account/useSigningGate";
import { UnlockModal } from "@/components/account/UnlockModal";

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
 *
 * THE UNLOCK GATE (E12-S2)
 * Cancel shipped before the gate did, so a locked trading account met
 * `useCancelOrder`'s bare throw - "Please unlock your account first" - naming a
 * door that did not exist in the app. `useSigningGate` now holds the cancel,
 * prompts, and RESUMES it, so the user gets the thing they clicked rather than
 * a password box and a second click. It also knows not to prompt at all when
 * the extension is doing the signing.
 */
export function CancelOrderButton({ order }: { order: CancellableOrder }) {
  const cancel = useCancelOrder();
  const gate = useSigningGate();
  const [error, setError] = useState<string | null>(null);

  const eligible = cancelEligibility(order);
  const descriptionId = useId();
  const alertId = useId();
  const problem = error ?? gate.blocked;
  const description = [
    order.orderId && TERMINAL.orderNumber(order.orderId),
    !eligible.canCancel && eligible.reason,
  ].filter(Boolean).join(". ");

  return (
    <>
      <button
        type="button"
        disabled={!eligible.canCancel || cancel.isPending}
        aria-busy={cancel.isPending || undefined}
        aria-describedby={problem ? `${descriptionId} ${alertId}` : descriptionId}
        title={description}
        onClick={async () => {
          if (!eligible.canCancel) return;
          setError(null);
          // The gate runs this immediately when nothing is locked, and holds it
          // until after a successful unlock when something is. Either way the
          // user's click produces the cancel, not a prompt and a dead end.
          await gate.run(async () => {
            try {
              await cancel.mutateAsync({
                orderId: eligible.orderId,
                base: eligible.base,
                quote: eligible.quote,
              });
            } catch (e) {
              setError(describeCancelError(e));
            }
          });
        }}
        className="min-w-[44px] min-h-[44px] max-w-full [overflow-wrap:anywhere] text-muted hover:text-failure disabled:opacity-40 disabled:hover:text-muted underline underline-offset-2 text-xs"
      >
        {cancel.isPending ? TERMINAL.cancellingOne : TERMINAL.cancel}
      </button>
      <span id={descriptionId} hidden>{description}</span>
      {problem && (
        <span id={alertId} role="alert" className="block text-xs [overflow-wrap:anywhere] text-failure mt-1">
          {problem}
        </span>
      )}
      <UnlockModal
        open={gate.unlockFor !== null}
        account={gate.pair}
        // Names the action, so a password box appearing mid-cancel does not
        // read as a phishing prompt.
        purpose={TERMINAL.cancelOnePurpose}
        onClose={gate.onDismiss}
        onUnlocked={gate.onUnlocked}
      />
    </>
  );
}
