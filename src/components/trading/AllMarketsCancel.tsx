import { useId, useRef, useState } from "react";
import { useCancelAllOrders } from "@orderbook/core/hooks";
import { Button } from "@/ui";
import { Sheet } from "@/ui/Sheet";
import { UnlockModal } from "@/components/account/UnlockModal";
import { useSigningGate } from "@/lib/account/useSigningGate";
import { useBulkCancelFocus } from "./useBulkCancelFocus";
import { bulkCancelError } from "@/lib/orders/bulkCancelError";
import { TRADE_VIEW } from "@/copy/tradeView";
import { TERMINAL as T } from "@/copy/terminal";

// Keep room for the full scope, including the count, as text grows.
const actionSize = "min-h-[44px] max-w-full !px-[4px] tracking-tight !py-[10px] scroll-my-[5px] !leading-tight [overflow-wrap:anywhere]";
// On short desktops allow for three lines in the wide layout, four in the narrow column.
const triggerClearance = [
  "max-md:scroll-mb-[calc(40dvh+5px)]",
  "md:scroll-mt-[clamp(5px,100dvh-2.625rem-21px,6rem)]",
  "lg:max-xl:scroll-mt-[clamp(5px,100dvh-3.5rem-21px,6rem)]",
  "md:[@media(max-height:640px)]:!leading-none md:[@media(max-height:640px)]:!py-[7px]",
].join(" ");

export function AllMarketsCancel({ count }: { count: number | null }) {
  const detailsId = useId();
  const outcomeId = useId();
  const cancel = useCancelAllOrders();
  const gate = useSigningGate();
  const busy = cancel.isPending || gate.unlockFor !== null;
  const trigger = useBulkCancelFocus(busy);
  const [review, setReview] = useState(false);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const problem = gate.blocked || error;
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
      setResult("");
      setError("");
      try {
        const actual = await cancel.mutateAsync({ allMarkets: true });
        setResult(actual === null ? T.unchecked : T.cancelled(actual));
      } catch (cause) {
        setError(bulkCancelError(cause));
      } finally { running.current = false; }
    });
  };
  return <>
    {eligible && <Button className={`${actionSize} trade-focus trade-focus-inset ${triggerClearance}`} variant="secondary" disabled={busy}
      aria-haspopup="dialog" aria-describedby={result || problem ? outcomeId : undefined}
      onClick={event => { trigger.current = event.currentTarget; setReview(true); }}>{T.bulk(count)}</Button>}
    {eligible && <Sheet scrollable open={review} onClose={() => setReview(false)} label={TRADE_VIEW.cancelWaiting}>
      <h2 className="account-cancel-heading font-semibold">{TRADE_VIEW.cancelWaiting}</h2>
      <div id={detailsId}>
        <p>{T.waiting(count)}</p><p>{T.scope}</p><p>{TRADE_VIEW.losePlace}</p>
      </div>
      <div className="mt-4 flex flex-wrap gap-2 justify-end">
        <Button className={`${actionSize} trade-focus`} variant="secondary" onClick={() => setReview(false)}>{T.keep}</Button>
        <Button className={actionSize} aria-describedby={detailsId} onClick={confirm}>{T.bulk(count)}</Button>
      </div>
    </Sheet>}
    {!problem && result && <p id={outcomeId} role="status">{result}</p>}
    {problem && <p id={outcomeId} role="alert" className="max-w-full [overflow-wrap:anywhere]">{problem}</p>}
    <UnlockModal open={gate.unlockFor !== null} account={gate.pair} purpose={T.cancelPurpose}
      onClose={gate.onDismiss} onUnlocked={gate.onUnlocked} />
  </>;
}
