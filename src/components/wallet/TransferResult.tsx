import { RiArrowDownLine } from "@remixicon/react";
import { Link } from "react-router-dom";
import { useId, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { copy } from "@/lib/format";
import { Card, Button } from "@/ui";
import { WALLET } from "@/lib/routes/wallet";
import { HISTORY_TAB, historyLink, type HistoryTab } from "@/lib/routes/history";
import { TRANSFER_PROGRESS as T } from "@/copy/transferProgress";
import { amountText } from "@/lib/trade/display";
import type { TransferOutcome } from "@/lib/wallet/transferProgress";
import type { FundingContext } from "@/lib/wallet/fundingDraft";
import { useDepositProgress, type DepositProgressTarget } from "@orderbook/core/hooks/useDepositProgress";

export type TransferResultValue = { outcome: TransferOutcome; amount: string; ticker: string;
  context: (FundingContext & { gatewayUrl: string }) | null };

function TradingUpdate({ target, afterApplied }: { target: DepositProgressTarget; afterApplied?: ReactNode }) {
  const { state, checking, refresh, contextMismatch } = useDepositProgress(target);
  const id = useId();
  const status = useRef<HTMLParagraphElement>(null);
  const retryFocused = useRef(false);
  const applied = state === "applied" && !checking && !contextMismatch;
  useLayoutEffect(() => {
    if (!applied && !contextMismatch) return;
    if (retryFocused.current && document.activeElement === document.body) status.current?.focus();
    retryFocused.current = false;
  }, [applied, contextMismatch]);

  if (contextMismatch) return <p ref={status} tabIndex={-1} role="status">{T.checkContext}</p>;
  return <div className="flex flex-col gap-2">
    <p id={id} ref={status} role="status" tabIndex={-1} aria-describedby={applied ? `${id}-balance` : undefined}>
      {checking ? T.checking : applied ? T.applied : state === "failed" ? T.checkFailed : T.waiting}
    </p>
    {applied ? <><p id={`${id}-balance`} className="text-xs text-muted">{T.reported}</p>{afterApplied}</>
      : <Button variant="secondary" className="min-h-[44px] aria-disabled:opacity-50"
          aria-describedby={id} aria-disabled={checking}
          onFocus={() => { retryFocused.current = true; }}
          onBlur={() => { retryFocused.current = false; }}
          onClick={() => { if (!checking) void refresh(); }}>{T.check}</Button>}
  </div>;
}

export function TransferReference({ hash }: { hash: string }) {
  return <ReferenceCopy key={hash} hash={hash} />;
}

function ReferenceCopy({ hash }: { hash: string }) {
  const id = useId();
  const [state, setState] = useState<"idle" | "pending" | "copied" | "failed">("idle");
  const busy = state === "pending";
  const stalePress = useRef(false);
  const staleSpace = useRef(false);
  const held = useRef(new Set<number>());
  const deferred = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    const pointers = held.current;
    const down = (event: PointerEvent) => pointers.add(event.pointerId);
    const release = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
      if (pointers.size || !deferred.current) return;
      const reveal = deferred.current;
      deferred.current = null;
      requestAnimationFrame(reveal);
    };
    const clear = () => {
      pointers.clear();
      deferred.current = null;
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", release, true);
    window.addEventListener("pointercancel", release, true);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", release, true);
      window.removeEventListener("pointercancel", release, true);
      window.removeEventListener("blur", clear);
    };
  }, []);

  async function copyReference(button: HTMLButtonElement, detail: number) {
    if (busy || (detail > 0 && stalePress.current)) return;
    // Invalidate any other press in progress, even across a fast reply.
    stalePress.current = staleSpace.current = true;
    // Make room at activation. A late reply must never disturb scrolling.
    const reveal = () => button.scrollIntoView?.({ block: "nearest", behavior: "instant" });
    if (held.current.size) {
      const start = window.scrollY;
      deferred.current = () => {
        if (!held.current.size && window.scrollY === start && document.activeElement === button) reveal();
      };
    } else reveal();
    setState("pending");
    setState(await copy(hash) ? "copied" : "failed");
  }

  return <div className="flex flex-col items-start gap-2 text-xs">
    <p>{T.reference}</p>
    <code id={id} className="select-all break-all max-w-full">{hash}</code>
    <Button type="button" variant="secondary"
      className="max-w-full trade-focus min-h-[44px] max-sm:!px-[8px] !py-[8px] scroll-mt-[5px] scroll-mb-[calc(40dvh+2.5rem+5px)] md:scroll-mb-[calc(2.5rem+5px)] md:scroll-mt-[min(40dvh,calc(6rem+5px))]"
      aria-busy={busy} aria-disabled={busy}
      onPointerDown={() => { stalePress.current = busy; }}
      onKeyDown={event => {
        if (event.key === " " && !event.repeat) staleSpace.current = busy;
        if ((busy || event.repeat) && (event.key === "Enter" || event.key === " ")) event.preventDefault();
      }}
      onKeyUp={event => {
        if (event.key === " " && staleSpace.current) event.preventDefault();
      }}
      onClick={event => void copyReference(event.currentTarget, event.detail)}
      aria-describedby={state === "failed" ? `${id} ${id}-error` : id}>
      {T.copy}
    </Button>
    <p role="status" aria-label={T.copy} className="empty:sr-only">{state === "copied" ? T.copied : null}</p>
    {state === "failed" && <p id={`${id}-error`} role="alert">
      {T.copyDenied} <RiArrowDownLine aria-hidden="true" className="inline-block size-[1em] align-middle" />
      <span className="block">{T.copyFailed.slice(T.copyDenied.length).trim()}</span>
    </p>}
  </div>;
}

export function TransferResult({ result, outcomeRef, back, scope, title = T.title, backLabel = T.again, busy = false, tab, afterApplied }: {
  outcomeRef?: Ref<HTMLParagraphElement>;
  result: TransferResultValue; back?: () => void; scope?: ReactNode; title?: string; backLabel?: string; busy?: boolean;
  /** The History tab this move appears on. Without it, a received send goes to withdrawals and anything else to deposits. */
  tab?: HistoryTab; afterApplied?: ReactNode;
}) {
  const { outcome } = result;
  const hash = "hash" in outcome ? outcome.hash : undefined;
  const message = outcome.state === "finalized" ? T.finalized : outcome.state === "requested" ? T.requested
    : outcome.state === "failed" ? outcome.why ? T.why[outcome.why] : T.failed : outcome.state === "refused" ? outcome.closed ? T.sendsClosed : T.refused : T.unknown;
  return <Card className="p-5 max-sm:!px-[12px] flex flex-col gap-4 [overflow-wrap:anywhere]" aria-label={title}>
    <h2 className="text-lg font-bold">{title}</h2>
    <p>{T.summary(amountText(result.amount, 38), result.ticker)}</p>
    <p ref={outcomeRef} tabIndex={-1} role="status">{message}</p>
    {outcome.state === "finalized" && (result.context
      ? <TradingUpdate key={hash} afterApplied={afterApplied} target={{ ...result.context, receipt: outcome }} />
      : <p role="status">{T.checkContext}</p>)}
    {outcome.state === "requested" && <p>{T.claim}</p>}
    {outcome.state === "requested" && <p>{T.claimFallback}</p>}
    {outcome.state === "unknown" && <p>{T.noRepeat}</p>}
    {hash && <TransferReference hash={hash} />}
    {scope ?? <p className="text-xs text-muted">{T.scope}</p>}
    <Link className="flex items-center min-h-[44px] text-text underline trade-focus font-semibold" to={WALLET.root}>{T.funds}</Link>
    {/* Lands on the list the result is about: a send is collected from the
        withdrawals tab, an add appears on the deposits tab (review of sprint 2). */}
    <Link className="flex items-center min-h-[44px] text-text underline trade-focus font-semibold" to={historyLink(tab ?? (outcome.state === "requested" ? HISTORY_TAB.withdrawals : HISTORY_TAB.deposits))}>{T.activity}</Link>
    {outcome.state !== "unknown" && back && <Button variant="secondary" className="min-h-[44px]" disabled={busy} onClick={back}>{backLabel}</Button>}
  </Card>;
}
