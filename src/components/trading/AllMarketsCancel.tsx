import { useId, useRef, useState } from "react";
import { useCancelAllOrders } from "@orderbook/core/hooks";
import { Button } from "@/ui";
import { Sheet } from "@/ui/Sheet";
import { UnlockModal } from "@/components/account/UnlockModal";
import { useSigningGate } from "@/lib/account/useSigningGate";
import { bulkCancelError } from "@/lib/orders/bulkCancelError";
import { TRADE_VIEW } from "@/copy/tradeView";
import { TERMINAL as T } from "@/copy/terminal";

export function AllMarketsCancel({ count }: { count: number | null }) {
  const detailsId = useId();
  const outcomeId = useId();
  const cancel = useCancelAllOrders();
  const gate = useSigningGate();
  const [review, setReview] = useState(false);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const running = useRef(false);
  const latest = useRef(count);
  latest.current = count;
  const eligible = count !== null && count > 0;
  if (review && !eligible) setReview(false);
  const confirm = async () => {
    setReview(false);
    setResult("");
    setError("");
    await gate.run(async () => {
      if (running.current || !latest.current) return;
      running.current = true;
      try {
        const actual = await cancel.mutateAsync({ allMarkets: true });
        setResult(actual === null ? T.unchecked : T.cancelled(actual));
      } catch (cause) {
        setError(bulkCancelError(cause));
      } finally { running.current = false; }
    });
  };
  return <>
    {eligible && <Button className="min-h-[44px] max-w-full [overflow-wrap:anywhere]" variant="secondary" disabled={cancel.isPending || gate.unlockFor !== null}
      aria-describedby={result || error || gate.blocked ? outcomeId : undefined}
      onClick={() => setReview(true)}>{T.bulk(count)}</Button>}
    {eligible && <Sheet scrollable open={review} onClose={() => setReview(false)} label={TRADE_VIEW.cancelWaiting}>
      <h2 className="font-semibold">{TRADE_VIEW.cancelWaiting}</h2>
      <div id={detailsId}>
        <p>{T.waiting(count)}</p><p>{T.scope}</p><p>{TRADE_VIEW.losePlace}</p>
      </div>
      <div className="mt-4 flex flex-wrap gap-2 justify-end">
        <Button className="min-h-[44px] max-w-full" variant="secondary" onClick={() => setReview(false)}>{T.keep}</Button>
        <Button className="min-h-[44px] max-w-full [overflow-wrap:anywhere]" aria-describedby={detailsId} onClick={confirm}>{T.bulk(count)}</Button>
      </div>
    </Sheet>}
    {result && <p id={outcomeId} role="status">{result}</p>}
    {(error || gate.blocked) && <p id={outcomeId} role="alert">{error || gate.blocked}</p>}
    <UnlockModal open={gate.unlockFor !== null} account={gate.pair} purpose={T.cancelPurpose}
      onClose={gate.onDismiss} onUnlocked={gate.onUnlocked} />
  </>;
}
