import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";
import type { useDeviceRemovalRecovery } from "@orderbook/core/hooks/useDeviceRemovalRecovery";
import { deviceAmountText } from "@/lib/account/deviceScope";
import { Button, Card } from "@/ui";

export function DeviceRemovalStatus({ recovery: r }: { recovery: ReturnType<typeof useDeviceRemovalRecovery> }) {
  if (r.failed) return <Card className="p-4 flex flex-col gap-3">
    <p role="alert">{T.readFailed}</p><Button onClick={() => r.refresh()}>{T.retry}</Button>
  </Card>;
  const a = r.attempt;
  if (!a) return null;
  return <Card className="p-4 flex flex-col gap-3 text-sm" aria-label={T.title}>
    <h2 className="font-semibold">{T.title}</h2>
    <p role="status">{a.state === "confirmed" ? T.confirmed : a.state === "failed" ? T.failed : a.state === "linked" ? T.linked : T.pending}</p>
    <dl className="text-xs break-all"><dt className="text-muted">{T.target}</dt><dd>{a.proxy}</dd></dl>
    <p className="text-xs text-muted">{T.kept}</p>
    {a.state === "pending" && <p className="text-xs text-muted">{T.history}</p>}
    {a.state === "confirmed" && <p className="text-xs text-muted">{T.lag}</p>}
    {a.observedBlock && <p className="text-xs text-muted">{T.height(deviceAmountText(a.observedBlock, 0))}</p>}
    {r.checkFailed && <p role="alert">{T.checkFailed}</p>}
    <details className="text-xs break-all"><summary>{T.details}</summary>
      <dl><dt>{T.owner}</dt><dd>{a.main}</dd><dt>{T.hash}</dt><dd>{a.hash}</dd></dl>
    </details>
    <Button disabled={r.busy} onClick={() => {
      const action = a.state === "pending" ? r.check(a.hash) : r.acknowledge(a.hash);
      // The hook keeps the failure visible beside this action.
      void action.catch(() => undefined);
    }}>{r.busy ? T.checking : a.state === "pending" ? T.check : T.done}</Button>
  </Card>;
}
