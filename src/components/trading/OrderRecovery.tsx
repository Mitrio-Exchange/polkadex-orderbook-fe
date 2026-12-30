import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useOrderRecovery } from "@orderbook/core/hooks/useOrderRecovery";
import { ORDER_RECOVERY as T } from "@/copy/orderRecovery";
import { HISTORY_TAB, historyLink } from "@/lib/routes/history";
import { useSigningGate } from "@/lib/account/useSigningGate";
import { UnlockModal } from "@/components/account/UnlockModal";
import { Button } from "@/ui";

// Recovery never calls place(). A read session may need the local key unlocked.
export function OrderRecovery({ onEmpty }: { onEmpty?: () => void }) {
  const recovery = useOrderRecovery();
  const gate = useSigningGate();
  const context = useId();
  const [requested, setRequested] = useState<string | null>(null);
  const attempt = recovery.attempt;
  const current = !recovery.failed && attempt?.state === "pending" && requested === attempt.body.client_id;
  // A history read or another tab may resolve or replace the request during unlock.
  const { unlockFor, onDismiss } = gate;
  useEffect(() => {
    if (unlockFor !== null && !current) onDismiss();
  }, [current, unlockFor, onDismiss]);
  const actions = useRef<HTMLDivElement | null>(null);
  const lostFocus = useRef(false);
  const trackActions = useCallback((node: HTMLDivElement | null) => {
    if (!node && actions.current?.contains(document.activeElement)) lostFocus.current = true;
    actions.current = node;
  }, []);
  // Check focus at removal. A previous focus event may already be stale.
  const controls = useMemo(() => {
    const track = () => {
      let element: HTMLElement | null = null;
      return (next: HTMLElement | null) => {
        if (!next && element === document.activeElement) lostFocus.current = true;
        element = next;
      };
    };
    return { details: track(), history: track() };
  }, []);
  useLayoutEffect(() => {
    const button = actions.current?.querySelector("button");
    const restore = lostFocus.current;
    lostFocus.current = false;
    if (!button) {
      if ((restore || unlockFor !== null) && document.activeElement === document.body) onEmpty?.();
      return;
    }
    if (recovery.failed && restore && document.activeElement === document.body) button.focus();
    // Restoring details can push the still-focused button below the viewport.
    if (document.activeElement === button) button.scrollIntoView?.({ block: "nearest" });
  }, [recovery.failed, !!attempt]);
  // Keep the same action button mounted across read errors, including while a dialog returns focus.
  if (recovery.failed) return <section className="m-4 rounded-xl border border-border p-4">
    <p id={context} role="alert">{T.readFailed}</p>
    <div ref={trackActions} key="actions">
      <Button className="min-h-[44px]" aria-describedby={context} variant="secondary" onClick={() => recovery.refresh()}>{T.refresh}</Button>
    </div>
  </section>;
  if (!attempt) return null;
  const pending = attempt.state === "pending";
  const id = attempt.body.client_id;
  const act = async () => {
    try {
      if (pending) await recovery.check(id);
      else await recovery.acknowledge(id);
    } catch { /* The mutation exposes the failure for this request. */ }
  };
  return <section aria-label={T.title} className="m-4 rounded-xl border border-border bg-surface-2 p-4 flex flex-col gap-2 text-sm">
    <h2 className="font-semibold">{T.title}</h2>
    <div id={context} className="flex flex-col gap-2">
      <p role="status">{pending ? T.pending : T.found}</p>
      {pending ? <><p>{T.blocked}</p><p className="text-muted">{T.missing}</p><p className="text-muted">{T.keepSite}</p></>
        : <><p>{attempt.match && T.reports[attempt.match.outcome]}</p><p className="text-muted">{T.source}</p></>}
      {recovery.checkFailed && <p role="alert">{T.checkFailed}</p>}
      {pending && gate.blocked && <p role="alert">{gate.blocked}</p>}
    </div>
    <details className="text-xs text-muted">
      <summary ref={controls.details} className="min-h-[44px] py-3 cursor-pointer">{T.details}</summary>
      <dl className="flex flex-col gap-1 mt-2">
        <dt>{T.reference}</dt><dd className="font-mono break-all">{id}</dd>
        <dt>{T.market}</dt><dd className="break-all">{attempt.body.market}</dd>
      </dl>
    </details>
    <div ref={trackActions} key="actions" className="flex flex-wrap items-center gap-4">
      <Button className="min-h-[44px] aria-disabled:opacity-50" aria-describedby={context}
        aria-disabled={recovery.checking} onClick={() => {
          if (recovery.checking) return;
          if (!pending) return act();
          setRequested(id);
          return gate.run(act);
        }}>
        {recovery.checking ? T.checking : pending ? T.check : T.done}
      </Button>
      <Link ref={controls.history} to={historyLink(HISTORY_TAB.orders, { check: true })} className="inline-flex min-h-[44px] items-center text-text underline trade-focus">{T.history}</Link>
    </div>
    <UnlockModal open={current && unlockFor !== null} account={gate.pair} purpose={T.unlock} onClose={gate.onDismiss} onUnlocked={gate.onUnlocked} />
  </section>;
}
