import { Link } from "react-router-dom";
import { formatDisplay } from "@orderbook/format";
import { useCancelRecovery } from "@orderbook/core/hooks/useCancelRecovery";
import { useSigningGate } from "@/lib/account/useSigningGate";
import { UnlockModal } from "@/components/account/UnlockModal";
import { CANCEL_RECOVERY as T } from "@/copy/cancelRecovery";
import { STOP_TRADE as C } from "@/copy/stopTrade";
import { WAITING_TRADES as W } from "@/copy/waitingTrades";
import { WALLET } from "@/lib/routes/wallet";
import { Button } from "@/ui";

export function CancelRecovery({ disabled = false }: { disabled?: boolean }) {
  const recovery = useCancelRecovery(disabled);
  const gate = useSigningGate();
  if (recovery.failed) return <div role="alert" className="space-y-2">
    <p>{T.readRecovery}</p><Button variant="secondary" onClick={() => { void recovery.refresh(); }}>{T.refresh}</Button>
  </div>;
  const rows = recovery.attempts.filter(a => !a.acknowledged);
  if (!rows.length) return null;
  return <section aria-label={T.title} className="border-t border-border pt-3 mt-3 space-y-3 text-sm">
    <h3 className="font-semibold">{T.title}</h3>
    <p>{T.scope}</p><p>{T.keep}</p>
    {rows.map(a => {
      const pending = a.state === "pending";
      const kind = pending ? "check" : "acknowledge";
      const action = recovery.action?.id === a.id && recovery.action.kind === kind ? recovery.action : null;
      return <div key={a.id} role="group" aria-label={W.trade(formatDisplay(a.orderId, { maxDecimals: 0 }))} className="rounded-lg border border-border p-3 space-y-2">
        <p className="font-semibold">{W.trade(formatDisplay(a.orderId, { maxDecimals: 0 }))}</p>
        <p role="status">{a.state === "pending" ? T.pending : C[a.state]}</p>
        {pending && action?.result && <><p role="status">{T.reports[action.result.state]}</p>
          <p className="text-xs text-muted">{T.checked}: <time dateTime={new Date(action.result.checkedAt).toISOString()}>{new Date(action.result.checkedAt).toLocaleString()}</time></p></>}
        {action?.failed && <p role="alert">{pending ? T.checkFailed : T.closeFailed}</p>}
        <Button variant="secondary" disabled={disabled || !!recovery.action?.busy || !!gate.unlockFor || pending && !!gate.issue}
          onClick={() => { if (pending) void gate.run(() => recovery.check(a.id)); else void recovery.acknowledge(a.id); }}>
          {action?.busy ? (pending ? T.checking : T.closing) : (pending ? T.check : T.done)}
        </Button>
      </div>;
    })}
    {gate.issue && <Link className="underline text-accent-2" to={WALLET.accounts}>{W.device}</Link>}
    {gate.blocked && <p role="alert">{gate.blocked}</p>}
    <p>{T.noRetry}</p><p>{T.bounded}</p><p className="text-xs text-muted">{T.source}</p>
    <UnlockModal open={!!gate.unlockFor && !disabled} account={gate.pair} purpose={T.unlock} onClose={gate.onDismiss} onUnlocked={gate.onUnlocked} />
  </section>;
}
