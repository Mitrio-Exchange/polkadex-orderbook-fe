import { useId, useLayoutEffect, useRef } from "react";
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

type Props = { disabled?: boolean; onEmpty?: () => void };

export function CancelRecovery({ disabled = false, onEmpty }: Props) {
  const recovery = useCancelRecovery(disabled);
  const gate = useSigningGate();
  const prefix = useId();
  const warningId = prefix + "-read";
  const scopeId = prefix + "-scope";
  const limitsId = prefix + "-limits";
  const sourceId = prefix + "-source";
  const deviceId = prefix + "-device";
  const panel = useRef<HTMLElement>(null);
  type Origin = { button: HTMLButtonElement; index: number; epoch: number; check?: boolean };
  const origin = useRef<Origin | null>(null);
  const held = useRef<{ attempt: (typeof recovery.attempts)[number]; from: Origin } | null>(null);
  const rows = recovery.attempts.filter(a => !a.acknowledged);
  const dismiss = () => {
    held.current = null;
    gate.onDismiss();
  };
  // A password prompt may outlive the saved request it was opened for.
  useLayoutEffect(() => {
    const request = held.current;
    if (!request) return;
    const { attempt, from } = request;
    if (!disabled && !recovery.failed && from.epoch === recovery.epoch &&
        rows.some(row => row.id === attempt.id && row.orderId === attempt.orderId &&
          row.createdAt === attempt.createdAt && row.state === "pending")) return;
    held.current = null;
    if (gate.unlockFor) {
      origin.current = from;
      gate.onDismiss();
    }
  });
  const remember = (button: HTMLButtonElement, index: number, check = false) => {
    origin.current = document.activeElement === button ? { button, index, epoch: recovery.epoch, check } : null;
  };
  // A refresh can remove the focused retry or receipt. Prefer the next
  // enabled row, then the nearest earlier row, without stealing focus.
  useLayoutEffect(() => {
    const from = origin.current;
    if (!from || gate.unlockFor) return;
    if (disabled || from.epoch !== recovery.epoch ||
        (document.activeElement !== document.body && document.activeElement !== from.button)) {
      origin.current = null;
      return;
    }
    if (recovery.action?.busy) return;
    if (from.button.isConnected) {
      if (from.check) origin.current = null;
      if (recovery.action?.failed && recovery.action.kind === "acknowledge" && !recovery.failed) {
        origin.current = null;
        from.button.focus();
      }
      return;
    }
    origin.current = null;
    const actions = Array.from(panel.current?.querySelectorAll<HTMLButtonElement>("button") ?? []);
    const target = actions.slice(from.index).find(button => !button.disabled) ??
      actions.slice(0, from.index).reverse().find(button => !button.disabled);
    if (target) target.focus();
    else if (recovery.failed) document.getElementById(prefix + "-retry")?.focus();
    else if (gate.issue && actions.length) document.getElementById(deviceId)?.focus();
    else onEmpty?.();
  });
  if (recovery.failed) return <div role="alert" className="space-y-2">
    <p id={warningId}>{T.readRecovery}</p>
    <Button id={prefix + "-retry"} className="min-h-[44px]" variant="secondary" aria-describedby={warningId}
      onClick={event => { remember(event.currentTarget, 0); void recovery.refresh(); }}>{T.refresh}</Button>
  </div>;
  const outcome = recovery.settled && <p role="status" className="text-sm">{T[recovery.settled]}</p>;
  // The note keeps its place when the last row goes, so a screen reader hears it once.
  return <>{outcome}{rows.length > 0 && <section ref={panel} aria-label={T.title} className="border-t border-border pt-3 mt-3 space-y-3 text-sm">
    <h3 className="font-semibold">{T.title}</h3>
    <p>{T.scope}</p><p>{T.keep}</p>
    {rows.map((a, index) => {
      const pending = a.state === "pending";
      const action = recovery.action?.id === a.id && (recovery.action.kind === "acknowledge") !== pending ? recovery.action : null;
      const settling = action?.kind === "settle" && action.busy;
      const checking = action?.kind === "check" && action.busy;
      const found = pending && !action?.busy ? action?.result : undefined;
      const way = found?.state === "waiting" ? { name: T.allow, help: T.allowHelp } :
        found?.ended ? { name: T.close, help: T.closeHelp } : null;
      const late = a.settled === "missing";
      const row = prefix + "-" + index;
      const description = [
        row + "-trade", row + "-state",
        pending && scopeId,
        late && row + "-late",
        action?.failed && row + "-error",
        action?.result && row + "-report",
        found && !way && row + "-later",
        action?.result && row + "-time",
        action?.result && limitsId,
        (!pending || action?.result) && sourceId,
        pending && gate.issue && deviceId,
      ].filter(Boolean).join(" ");
      return <div key={a.id} role="group" aria-labelledby={row + "-trade"} className="rounded-lg border border-border p-3 space-y-2">
        <p id={row + "-trade"} className="font-semibold">{W.trade(formatDisplay(a.orderId, { maxDecimals: 0 }))}</p>
        <p id={row + "-state"} role="status">{a.state === "pending" ? T.pending : late ? C.missing : C[a.state]}</p>
        {late && <p id={row + "-late"}>{C.missingHelp}</p>}
        {pending && action?.result && <><p id={row + "-report"} role="status">{T.reports[action.result.ended && action.result.state === "unknown" ? "gone" : action.result.state]}</p>
          <p id={row + "-time"} className="text-xs text-muted">{T.checked}: <time dateTime={new Date(action.result.checkedAt).toISOString()}>{new Date(action.result.checkedAt).toLocaleString()}</time></p></>}
        {action?.failed && <p id={row + "-error"} role="alert">{action.kind === "settle" ? T.settleFailed : pending ? T.checkFailed : T.closeFailed}</p>}
        <Button className="min-h-[44px] aria-disabled:opacity-50" variant="secondary" aria-describedby={description}
          onBlur={event => {
            if (checking && origin.current?.button === event.currentTarget) origin.current = null;
          }}
          aria-busy={checking} aria-disabled={checking || undefined}
          disabled={disabled || (!!recovery.action?.busy && !checking) || !!gate.unlockFor || pending && !!gate.issue}
          onClick={event => {
            if (checking) return;
            if (pending) {
              const request = { attempt: a, from: { button: event.currentTarget, index, epoch: recovery.epoch } };
              held.current = request;
              void gate.run(async () => {
                if (held.current !== request) return;
                held.current = null;
                remember(request.from.button, request.from.index, true);
                await recovery.check(a.id);
              });
            } else {
              remember(event.currentTarget, index);
              void recovery.acknowledge(a.id);
            }
          }}>
          {pending ? (checking ? T.checking : T.check) : action?.busy ? T.closing : T.done}
        </Button>
        {way && <p id={row + "-way"} role="status">{way.help}</p>}
        {found && !way && <p id={row + "-later"} role="status">{T.cannotSettle}</p>}
        {(way || settling) && <Button full className="min-h-[44px] aria-disabled:opacity-50" aria-describedby={way ? row + "-trade " + row + "-way" : row + "-trade"} aria-busy={settling} aria-disabled={settling || undefined}
          disabled={disabled || !!gate.unlockFor || !!gate.issue}
          onClick={event => {
            if (settling) return;
            const from = { button: event.currentTarget, index, epoch: recovery.epoch };
            const request = { attempt: a, from }; held.current = request;
            void gate.run(async () => {
              if (held.current !== request) return;
              held.current = null;
              remember(from.button, from.index);
              await recovery.settle(a.id);
            });
          }}>{settling ? T.settling : way?.name}</Button>}
      </div>;
    })}
    {gate.issue && <Link id={deviceId} className="inline-flex items-center min-h-[44px] underline text-accent-2" to={WALLET.accounts}>{W.device}</Link>}
    {gate.blocked && <p role="alert">{gate.blocked}</p>}
    <p id={scopeId}>{T.noRetry}</p><p id={limitsId}>{T.bounded}</p><p id={sourceId} className="text-xs text-muted">{T.source}</p>
    <UnlockModal open={!!gate.unlockFor && !disabled} account={gate.pair} purpose={T.unlock} onClose={dismiss} onUnlocked={gate.onUnlocked} />
  </section>}</>;
}
