import { useEffect, useId, useRef } from "react";
import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";
import type { useDeviceRemovalRecovery } from "@orderbook/core/hooks/useDeviceRemovalRecovery";
import { deviceAmountText } from "@/lib/account/deviceScope";
import { Button, Card } from "@/ui";
import { moreRemovalHistory } from "@/lib/account/removalHistory";
import { RemovalNodeChoice } from "./RemovalNodeChoice";

export function DeviceRemovalStatus({ recovery: r }: { recovery: ReturnType<typeof useDeviceRemovalRecovery> }) {
  const outcomeId = useId();
  const keyId = useId();
  const errorId = useId();
  const warning = useRef<HTMLParagraphElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (r.busy || !r.checkFailed) return;
    const opener = trigger.current;
    trigger.current = null;
    if (opener && (document.activeElement === opener || document.activeElement === document.body)) {
      warning.current?.focus();
    }
  }, [r.busy, r.checkFailed]);
  if (r.failed) return <Card className="p-4 flex flex-col gap-3">
    <p id={errorId} role="alert">{T.readFailed}</p>
    <Button className="min-h-[44px]" aria-describedby={errorId} onClick={() => r.refresh()}>{T.retry}</Button>
    {r.busy && <Button className="min-h-[44px]" variant="secondary" disabled={r.stopped} onClick={r.stop}>{T.historyStop}</Button>}
  </Card>;
  const a = r.attempt;
  if (!a) return null;
  const more = moreRemovalHistory(a.history);
  const hasRange = a.history && BigInt(a.history.headBlock) > BigInt(a.history.floorBlock);
  return <Card className="p-4 flex flex-col gap-3 text-sm" aria-label={T.title}>
    <h2 className="font-semibold">{T.title}</h2>
    <p id={outcomeId} role="status">{a.state === "confirmed" ? T.confirmed : a.state === "failed" ? T.failed : a.state === "linked" ? T.linked : T.pending}</p>
    <dl id={keyId} className="text-xs break-all"><dt className="text-muted">{T.target}</dt><dd>{a.proxy}</dd></dl>
    <p className="text-xs text-muted">{T.kept}</p>
    {a.state === "pending" && <p className="text-xs text-muted">{T.history}</p>}
    {a.state === "pending" && a.history && (hasRange ? <div className="flex flex-col gap-2 text-xs text-muted">
      <p>{T.historyProgress(deviceAmountText(BigInt(a.history.headBlock) - BigInt(a.history.nextBlock), 0),
        deviceAmountText(BigInt(a.history.headBlock) - BigInt(a.history.floorBlock), 0))}</p>
      <p>{more ? T.historyMore : T.historyComplete}</p>
    </div> : <p className="text-xs text-muted">{T.historyWaiting}</p>)}
    {a.state === "pending" && r.stopped && <p role="status">{T.historyStopped}</p>}
    {a.state === "confirmed" && <p className="text-xs text-muted">{T.lag}</p>}
    {a.observedBlock && <p className="text-xs text-muted">{T.height(deviceAmountText(a.observedBlock, 0))}</p>}
    {r.checkFailed && <p id={errorId} ref={warning} tabIndex={-1} role="alert">{r.checkError}</p>}
    {r.nodeHost && <p className="text-xs text-muted break-all">{T.nodeSelected} <span>{r.nodeHost}</span></p>}
    <details className="text-xs break-all"><summary className="min-h-[44px] cursor-pointer py-3">{T.details}</summary>
      <dl><dt>{T.owner}</dt><dd>{a.main}</dd><dt>{T.hash}</dt><dd>{a.hash}</dd></dl>
      {a.history && hasRange && <p>{T.historyRange(deviceAmountText(BigInt(a.history.floorBlock) + 1n, 0), deviceAmountText(a.history.headBlock, 0))}</p>}
    </details>
    <Button className="min-h-[44px]" disabled={r.busy}
      aria-describedby={`${outcomeId} ${keyId}${r.checkFailed ? " " + errorId : ""}`}
      onClick={event => {
        trigger.current = event.currentTarget;
        const action = a.state === "pending" ? r.check(a.hash) : r.acknowledge(a.hash);
        // Only a failure of this action should move focus to the shared warning.
        void action.then(() => { trigger.current = null; }, () => undefined);
      }}>{r.busy ? a.state === "pending" ? T.historySearching : T.checking : a.state === "pending" ? more ? T.historyContinue : T.check : T.done}</Button>
    {r.busy && a.state === "pending" && <Button className="min-h-[44px]" variant="secondary" disabled={r.stopped} onClick={r.stop}>{T.historyStop}</Button>}
    {a.state === "pending" && <RemovalNodeChoice key={`${a.main}:${a.hash}`} recovery={r} hash={a.hash} />}
  </Card>;
}
