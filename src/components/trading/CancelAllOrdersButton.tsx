import { TERMINAL } from "@/copy/terminal";
import { TRADE_VIEW } from "@/copy/tradeView";
import { useId, useState } from "react";
import { useCancelAllOrders } from "@orderbook/core/hooks";

import { Button, Modal } from "@/ui";
import { UnlockModal } from "@/components/account/UnlockModal";
import { useSigningGate } from "@/lib/account/useSigningGate";
import { useBulkCancelFocus } from "./useBulkCancelFocus";
import { bulkCancelError } from "@/lib/orders/bulkCancelError";
import type { CancellableOrder } from "@/lib/orders/cancellable";
import { type CancelAllScope, cancelAllScope, cancelAllConfirm, cancelAllLabel } from "@/lib/orders/cancelAll";

/**
 * Cancel every open order in ONE market.
 *
 * `useCancelAllOrders` had no caller at all - the hook shipped and nothing could
 * reach it (backlog E12-S1). Single cancel has been live since 2026-08-07, so
 * clearing a book meant pressing Cancel once per order.
 *
 * WHAT THIS IS CAREFUL ABOUT
 *
 * The mutation takes `{ market }`. It is not a global cancel, and a control
 * labelled "Cancel all" beside a list showing several markets would cancel a
 * subset and report success - leaving the user believing they are flat when they
 * are not. `cancelAllScope` computes what one call would really do, returns
 * `ambiguous` when no single market is in view, and the label names the market
 * so the control cannot be misread even by someone who never opens the
 * confirmation.
 *
 * IT CONFIRMS, AND THE CONFIRMATION CARRIES THE NUMBERS. Cancelling is
 * irreversible in the way that matters: the orders lose their place in the book
 * and have to be replaced at whatever the price is then. One sentence of
 * friction is worth it, and that sentence states the count and the market,
 * because those are the two facts that decide whether the user meant to press
 * it.
 *
 * THE CONFIRMATION IS A PLAIN MODAL, DELIBERATELY. Learnings 7.2d: OFE's silent
 * cancel came from opening the unlock modal from inside a closing PopConfirm
 * nested in a Dropdown, with Radix tearing down both layers in one gesture. The
 * unlock gate can open a modal, so this must not itself live inside a dismissing
 * layer. Confirm first, close it, then run the gate.
 */
export function CancelAllOrdersButton({
  orders,
  market,
  marketLabel,
}: {
  orders: ReadonlyArray<CancellableOrder> | null | undefined;
  /** The market in view. Null on a screen listing several - see above. */
  market: string | null | undefined;
  /** Human name for the market, when there is one. Falls back to the id. */
  marketLabel?: string;
}) {
  const scope = cancelAllScope(orders, market);

  // Nothing to cancel, or nothing one call can serve. Render nothing rather
  // than a disabled control: there is no prior step the user could take here,
  // which is the third row of the 5.8 table.
  if (scope.kind !== "ready") return null;

  // Changing or losing the market discards both confirmation and a held unlock.
  return <MarketCancel key={scope.market} scope={scope} marketLabel={marketLabel?.trim() || scope.market} />;
}

// Keep room for the market name as text grows. Long pairs may still
// need to wrap inside both the panel and the confirmation.
const actionSize = "min-h-[44px] max-w-full !px-[6px] !py-[10px] [overflow-wrap:anywhere]";

// Reserve the sticky header without pushing the focused action below
// the viewport. Allow two lines, or three in the narrow desktop column,
// plus 22px of padding and border and 4px for the focus outline.
const triggerClearance = [
  "max-md:scroll-mb-[calc(40dvh+5px)]",
  "md:scroll-mt-[clamp(5px,100dvh-2.5rem-26px,6rem)]",
  "lg:max-xl:scroll-mt-[clamp(5px,100dvh-3.75rem-26px,6rem)]",
].join(" ");

function MarketCancel({ scope, marketLabel }: {
  scope: Extract<CancelAllScope, { kind: "ready" }>;
  marketLabel: string;
}) {
  const detailsId = useId();
  const outcomeId = useId();
  const cancelAll = useCancelAllOrders();
  const gate = useSigningGate();
  const busy = cancelAll.isPending || gate.unlockFor !== null;
  const trigger = useBulkCancelFocus(busy);
  const [error, setError] = useState<string | null>(null);
  const problem = gate.blocked || error;
  const [result, setResult] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const label = cancelAllLabel(scope, marketLabel)!;
  const confirm = cancelAllConfirm(scope, marketLabel)!;

  const run = async () => {
    setConfirming(false);
    // The gate runs this immediately when nothing is locked, and holds it until
    // after a successful unlock when something is.
    await gate.run(async () => {
      setError(null);
      setResult(null);
      try {
        const count = await cancelAll.mutateAsync({ market: scope.market });
        setResult(count === null ? TERMINAL.unchecked : TERMINAL.cancelled(count));
      } catch (e) {
        setError(bulkCancelError(e));
      }
    });
  };

  return (
    <>
      <Button
        variant="secondary"
        className={`${actionSize} trade-focus ${triggerClearance}`}
        aria-haspopup="dialog"
        disabled={busy}
        aria-describedby={result || problem ? outcomeId : undefined}
        onClick={event => { trigger.current = event.currentTarget; setConfirming(true); }}
      >
        {cancelAll.isPending ? TERMINAL.cancelling : label}
      </Button>

      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        title={TRADE_VIEW.cancelWaiting}
        responsiveHeading
      >
        <div id={detailsId}>
          <p className="text-sm">{confirm}</p>
          <p className="text-sm mt-2">{TERMINAL.marketScope}</p>
          <p className="text-xs text-muted mt-2">{TRADE_VIEW.losePlace}</p>
        </div>
        <div className="flex flex-wrap gap-2 justify-end mt-4">
          <Button variant="secondary" className={`${actionSize} trade-focus`} onClick={() => setConfirming(false)}>
            {TERMINAL.keep}
          </Button>
          <Button className={actionSize} aria-describedby={detailsId} onClick={run}>
            {label}
          </Button>
        </div>
      </Modal>

      {!problem && result && <p id={outcomeId} role="status" className="text-xs mt-1">{result}</p>}
      {problem && (
        <span id={outcomeId} role="alert" className="block text-xs text-failure mt-1">
          {problem}
        </span>
      )}

      <UnlockModal
        open={gate.unlockFor !== null}
        account={gate.pair}
        // Names the action, so a password box appearing mid-cancel does not
        // read as a phishing prompt. Plural, because this one is not one order.
        purpose={TERMINAL.marketPurpose(marketLabel)}
        onClose={gate.onDismiss}
        onUnlocked={gate.onUnlocked}
      />
    </>
  );
}
