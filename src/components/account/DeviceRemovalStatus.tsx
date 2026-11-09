import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";
import type { useDeviceRemovalRecovery } from "@orderbook/core/hooks/useDeviceRemovalRecovery";
import { deviceAmountText } from "@/lib/account/deviceScope";
import { Button, Card } from "@/ui";
import { moreRemovalHistory } from "@/lib/account/removalHistory";
import { RemovalNodeChoice } from "./RemovalNodeChoice";

export function DeviceRemovalStatus({ recovery: r }: { recovery: ReturnType<typeof useDeviceRemovalRecovery> }) {
  if (r.failed) return <Card className="p-4 flex flex-col gap-3">
    <p role="alert">{T.readFailed}</p><Button onClick={() => r.refresh()}>{T.retry}</Button>
    {r.busy && <Button variant="secondary" disabled={r.stopped} onClick={r.stop}>{T.historyStop}</Button>}
  </Card>;
  const a = r.attempt;
  if (!a) return null;
  const more = moreRemovalHistory(a.history);
  const hasRange = a.history && BigInt(a.history.headBlock) > BigInt(a.history.floorBlock);
  return <Card className="p-4 flex flex-col gap-3 text-sm" aria-label={T.title}>
    <h2 className="font-semibold">{T.title}</h2>
    <p role="status">{a.state === "confirmed" ? T.confirmed : a.state === "failed" ? T.failed : a.state === "linked" ? T.linked : T.pending}</p>
    <dl className="text-xs break-all"><dt className="text-muted">{T.target}</dt><dd>{a.proxy}</dd></dl>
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
    {r.checkFailed && <p role="alert">{r.checkError}</p>}
    {r.nodeHost && <p className="text-xs text-muted break-all">{T.nodeSelected} <span>{r.nodeHost}</span></p>}
    <details className="text-xs break-all"><summary>{T.details}</summary>
      <dl><dt>{T.owner}</dt><dd>{a.main}</dd><dt>{T.hash}</dt><dd>{a.hash}</dd></dl>
      {a.history && hasRange && <p>{T.historyRange(deviceAmountText(BigInt(a.history.floorBlock) + 1n, 0), deviceAmountText(a.history.headBlock, 0))}</p>}
    </details>
    <Button disabled={r.busy} onClick={() => {
      const action = a.state === "pending" ? r.check(a.hash) : r.acknowledge(a.hash);
      // The hook keeps the failure visible beside this action.
      void action.catch(() => undefined);
    }}>{r.busy ? a.state === "pending" ? T.historySearching : T.checking : a.state === "pending" ? more ? T.historyContinue : T.check : T.done}</Button>
    {r.busy && a.state === "pending" && <Button variant="secondary" disabled={r.stopped} onClick={r.stop}>{T.historyStop}</Button>}
    {a.state === "pending" && <RemovalNodeChoice key={`${a.main}:${a.hash}`} recovery={r} hash={a.hash} />}
  </Card>;
}
