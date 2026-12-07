import { useRef, useState } from "react";
import { useCancelAllOrders } from "@orderbook/core/hooks";
import { Button } from "@/ui";
import { Sheet } from "@/ui/Sheet";
import { UnlockModal } from "@/components/account/UnlockModal";
import { useSigningGate } from "@/lib/account/useSigningGate";
import { describeCancelError } from "@/lib/orders/cancellable";
import { TRADE_VIEW } from "@/copy/tradeView";
import { TERMINAL as T } from "@/copy/terminal";

export function AllMarketsCancel({ count }: { count: number | null }) {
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
    await gate.run(async () => {
      if (running.current || !latest.current) return;
      running.current = true;
      try {
        const actual = await cancel.mutateAsync({ allMarkets: true });
        setResult(actual === null ? T.unchecked : T.cancelled(actual));
      } catch (cause) {
        setError(describeCancelError(cause));
      } finally { running.current = false; }
    });
  };
  return <>
    {eligible && <Button size="sm" variant="secondary" disabled={cancel.isPending || gate.unlockFor !== null}
      onClick={() => { setResult(""); setError(""); setReview(true); }}>{T.bulk(count)}</Button>}
    {eligible && <Sheet open={review} onClose={() => setReview(false)} label={TRADE_VIEW.cancelWaiting}>
      <h2 className="font-semibold">{TRADE_VIEW.cancelWaiting}</h2>
      <p>{T.waiting(count)}</p><p>{T.scope}</p><p>{TRADE_VIEW.losePlace}</p>
      <div className="mt-4 flex flex-wrap gap-2 justify-end">
        <Button variant="secondary" onClick={() => setReview(false)}>{T.keep}</Button>
        <Button onClick={confirm}>{T.bulk(count)}</Button>
      </div>
    </Sheet>}
    {result && <p role="status">{result}</p>}
    {(error || gate.blocked) && <p role="alert">{error || gate.blocked}</p>}
    <UnlockModal open={gate.unlockFor !== null} account={gate.pair} purpose={T.cancelPurpose}
      onClose={gate.onDismiss} onUnlocked={gate.onUnlocked} />
  </>;
}
