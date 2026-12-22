import { useId } from "react";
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
  const prefix = useId();
  const warningId = prefix + "-read";
  const scopeId = prefix + "-scope";
  const limitsId = prefix + "-limits";
  const sourceId = prefix + "-source";
  const deviceId = prefix + "-device";
  if (recovery.failed) return <div role="alert" className="space-y-2">
    <p id={warningId}>{T.readRecovery}</p>
    <Button variant="secondary" aria-describedby={warningId} onClick={() => { void recovery.refresh(); }}>{T.refresh}</Button>
  </div>;
  const rows = recovery.attempts.filter(a => !a.acknowledged);
  if (!rows.length) return null;
  return <section aria-label={T.title} className="border-t border-border pt-3 mt-3 space-y-3 text-sm">
    <h3 className="font-semibold">{T.title}</h3>
    <p>{T.scope}</p><p>{T.keep}</p>
    {rows.map((a, index) => {
      const pending = a.state === "pending";
      const kind = pending ? "check" : "acknowledge";
      const action = recovery.action?.id === a.id && recovery.action.kind === kind ? recovery.action : null;
      const row = prefix + "-" + index;
      const description = [
        row + "-trade", row + "-state",
        pending && scopeId,
        action?.failed && row + "-error",
        action?.result && row + "-report",
        action?.result && row + "-time",
        action?.result && limitsId,
        (!pending || action?.result) && sourceId,
        pending && gate.issue && deviceId,
      ].filter(Boolean).join(" ");
      return <div key={a.id} role="group" aria-labelledby={row + "-trade"} className="rounded-lg border border-border p-3 space-y-2">
        <p id={row + "-trade"} className="font-semibold">{W.trade(formatDisplay(a.orderId, { maxDecimals: 0 }))}</p>
        <p id={row + "-state"} role="status">{a.state === "pending" ? T.pending : C[a.state]}</p>
        {pending && action?.result && <><p id={row + "-report"} role="status">{T.reports[action.result.state]}</p>
          <p id={row + "-time"} className="text-xs text-muted">{T.checked}: <time dateTime={new Date(action.result.checkedAt).toISOString()}>{new Date(action.result.checkedAt).toLocaleString()}</time></p></>}
        {action?.failed && <p id={row + "-error"} role="alert">{pending ? T.checkFailed : T.closeFailed}</p>}
        <Button variant="secondary" aria-describedby={description}
          disabled={disabled || !!recovery.action?.busy || !!gate.unlockFor || pending && !!gate.issue}
          onClick={() => { if (pending) void gate.run(() => recovery.check(a.id)); else void recovery.acknowledge(a.id); }}>
          {action?.busy ? (pending ? T.checking : T.closing) : (pending ? T.check : T.done)}
        </Button>
      </div>;
    })}
    {gate.issue && <Link id={deviceId} className="inline-flex items-center min-h-[44px] underline text-accent-2" to={WALLET.accounts}>{W.device}</Link>}
    {gate.blocked && <p role="alert">{gate.blocked}</p>}
    <p id={scopeId}>{T.noRetry}</p><p id={limitsId}>{T.bounded}</p><p id={sourceId} className="text-xs text-muted">{T.source}</p>
    <UnlockModal open={!!gate.unlockFor && !disabled} account={gate.pair} purpose={T.unlock} onClose={gate.onDismiss} onUnlocked={gate.onUnlocked} />
  </section>;
}
