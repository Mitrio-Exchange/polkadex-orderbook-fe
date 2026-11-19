import { useState } from "react";
import { Link } from "react-router-dom";
import { useOrderRecovery } from "@orderbook/core/hooks/useOrderRecovery";
import { ORDER_RECOVERY as T } from "@/copy/orderRecovery";
import { HISTORY_TAB, historyLink } from "@/lib/routes/history";
import { useSigningGate } from "@/lib/account/useSigningGate";
import { UnlockModal } from "@/components/account/UnlockModal";
import { Button } from "@/ui";

// Recovery never calls place(). A read session may need the local key unlocked.
export function OrderRecovery() {
  const recovery = useOrderRecovery();
  const gate = useSigningGate();
  const [localError, setLocalError] = useState<string | null>(null);
  if (recovery.failed) return <section className="m-4 rounded-xl border border-border p-4">
    <p role="alert">{T.readFailed}</p>
    <Button variant="secondary" onClick={() => recovery.refresh()}>{T.refresh}</Button>
  </section>;
  const attempt = recovery.attempt;
  if (!attempt) return null;
  const pending = attempt.state === "pending";
  const id = attempt.body.client_id;
  const act = async () => {
    setLocalError(null);
    try {
      if (pending) await recovery.check(id);
      else await recovery.acknowledge(id);
    } catch { setLocalError(id); }
  };
  return <section aria-label={T.title} className="m-4 rounded-xl border border-border bg-surface-2 p-4 flex flex-col gap-2 text-sm">
    <h2 className="font-semibold">{T.title}</h2>
    <p role="status">{pending ? T.pending : T.found}</p>
    {pending ? <><p>{T.blocked}</p><p className="text-muted">{T.missing}</p><p className="text-muted">{T.keepSite}</p></>
      : <><p>{attempt.match && T.reports[attempt.match.outcome]}</p><p className="text-muted">{T.source}</p></>}
    {(recovery.checkFailed || localError === id) && <p role="alert">{T.checkFailed}</p>}
    {gate.blocked && <p role="alert">{gate.blocked}</p>}
    <details className="text-xs text-muted">
      <summary>{T.details}</summary>
      <dl className="flex flex-col gap-1 mt-2">
        <dt>{T.reference}</dt><dd className="font-mono break-all">{id}</dd>
        <dt>{T.market}</dt><dd>{attempt.body.market}</dd>
      </dl>
    </details>
    <div className="flex flex-wrap items-center gap-4">
      <Button disabled={recovery.checking} onClick={() => pending ? gate.run(act) : act()}>
        {recovery.checking ? T.checking : pending ? T.check : T.done}
      </Button>
      <Link to={historyLink(HISTORY_TAB.orders, { check: true })} className="text-accent-2 underline">{T.history}</Link>
    </div>
    <UnlockModal open={gate.unlockFor !== null} account={gate.pair} purpose={T.unlock} onClose={gate.onDismiss} onUnlocked={gate.onUnlocked} />
  </section>;
}
