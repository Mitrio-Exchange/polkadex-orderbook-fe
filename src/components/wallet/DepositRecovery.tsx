import { useId, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { Link } from "react-router-dom";
import { Card, Button } from "@/ui";
import { DEPOSIT_RECOVERY as T } from "@/copy/depositRecovery";
import { TRANSFER_PROGRESS as P } from "@/copy/transferProgress";
import { WALLET } from "@/lib/routes/wallet";
import { venueConfig } from "@/config/venue";
import { moreDepositHistory } from "@/lib/wallet/depositHistory";
import { unitsText } from "@orderbook/core/utils/orderbookService/venue/units";
import { deviceAmountText } from "@/lib/account/deviceScope";
import type { useDepositRecovery } from "@orderbook/core/hooks/useDepositRecovery";
import { TransferReference, TransferResult } from "./TransferResult";
import { DepositFileDetails, DepositRecoveryFile } from "./DepositRecoveryFile";
import { DepositNodeChoice } from "./DepositNodeChoice";

export function DepositRecovery({ recovery: r, outcomeRef, onDone, afterApplied }: { outcomeRef?: RefObject<HTMLParagraphElement>; recovery: ReturnType<typeof useDepositRecovery>; onDone?: () => void; afterApplied?: ReactNode }) {
  const id = useId();
  const focused = useRef<"search" | "stop" | "withdraw" | null>(null);
  const withdrawLink = useRef<HTMLAnchorElement>(null);
  const localOutcome = useRef<HTMLParagraphElement>(null);
  const outcome = outcomeRef ?? localOutcome;
  const resolved = !!r.attempt && r.attempt.outcome.state !== "unknown";
  useLayoutEffect(() => {
    if (r.busy && !resolved) return;
    if (focused.current && document.activeElement === document.body) {
      if (focused.current === "withdraw") withdrawLink.current?.focus();
      else if (resolved) outcome.current?.focus();
      else if (focused.current === "stop") {
        const retry = document.getElementById(`${id}-search`);
        retry?.focus();
        retry?.scrollIntoView?.({ block: "center" });
      }
    }
    if (resolved || focused.current === "stop") focused.current = null;
  }, [r.busy, resolved, id, outcome]);

  const withdraw = <Link ref={withdrawLink}
    onFocus={() => { focused.current = "withdraw"; }}
    onBlur={() => { focused.current = null; }}
    className="flex items-center min-h-[44px] text-text underline trade-focus font-semibold" to={`${WALLET.transfer}?direction=to-funding`}>{T.withdraw}</Link>;
  const scope = <div className="text-xs text-muted flex flex-col gap-2"><p>{T.kept}</p><p>{T.origin}</p>
    {r.nodeHost && <div><p>{T.nodeSelected}</p><code className="break-all">{r.nodeHost}</code><p>{T.nodeUnverified}</p></div>}
    {r.attempt?.imported && <DepositFileDetails {...r.attempt} />}</div>;
  if (r.loading || r.failed) return <Card className="p-5 flex flex-col gap-4">
    <p ref={outcome} tabIndex={-1} id={id} role={r.failed ? "alert" : "status"}>{r.failed ? T.readFailed : T.loading}</p>
    {r.failed && <Button variant="secondary" className="min-h-[44px]" aria-describedby={id} onClick={r.refresh}>{T.retry}</Button>}{withdraw}
  </Card>;
  const a = r.attempt; if (!a) return null;
  if (a.outcome.state !== "unknown") {
    const config = venueConfig.ok ? venueConfig.config : null;
    return <div className="flex flex-col gap-3">
      <TransferResult outcomeRef={outcome} afterApplied={afterApplied} title={T.title} scope={scope} backLabel={T.done} busy={r.busy}
        result={{ amount: unitsText(BigInt(a.units), a.decimals), ticker: a.ticker, outcome: a.outcome,
          // Journal reads already compare wallet bytes. Use its current display
          // address for the existing progress hook's strict UI identity guard.
          context: config ? { mainAddress: r.main, genesisHash: config.genesisHash, venueId: config.venueId, pallet: config.pallet, gatewayUrl: config.gatewayUrl } : null }}
        back={onDone && (() => { onDone(); void r.acknowledge(a.hash); })} />
      {r.error && <p role="alert">{r.error}</p>}
      {r.closeError && <p role="alert">{r.closeError}</p>}{withdraw}
      <DepositRecoveryFile recovery={r} />
    </div>;
  }
  const description = [id, r.stopped && `${id}-stopped`, r.error && `${id}-error`].filter(Boolean).join(" ");
  const more = moreDepositHistory(a.history);
  const failure = r.error && <p id={`${id}-error`} role="alert">{r.error}</p>;
  const stop = r.busy && <Button variant="secondary" className="min-h-[44px] aria-disabled:opacity-50"
      aria-disabled={r.stopped} aria-describedby={description}
      onFocus={() => { focused.current = "stop"; }}
      onBlur={() => { focused.current = null; }}
      onClick={() => { if (!r.stopped) r.stop(); }}>{T.stop}</Button>;
  return <Card className="p-5 flex flex-col gap-4 [overflow-wrap:anywhere]" aria-label={T.title}>
    <h2 className="text-lg font-bold">{T.title}</h2>
    <p>{P.summary(unitsText(BigInt(a.units), a.decimals), a.ticker)}</p>
    <p ref={outcome} tabIndex={-1} id={id} role="status">{r.busy ? T.checking : T.pending}</p>{scope}
    {a.history && <div className="text-xs text-muted">
      <p>{T.progress(deviceAmountText(BigInt(a.history.headBlock) - BigInt(a.history.nextBlock), 0), deviceAmountText(BigInt(a.history.headBlock) - BigInt(a.history.floorBlock), 0))}</p>
      {!more && <p>{T.searched}</p>}
    </div>}
    {r.stopped && <p id={`${id}-stopped`} role="status">{T.stopped}</p>}
    {!r.nodeHost && failure}
    {r.closeError && <p role="alert">{r.closeError}</p>}
    <Button id={`${id}-search`} className="min-h-[44px] aria-disabled:opacity-50"
      aria-describedby={description} aria-disabled={r.busy} aria-busy={r.busy}
      onFocus={() => { focused.current = "search"; }}
      onBlur={() => { focused.current = null; }}
      onClick={() => { if (!r.busy) void r.check(a.hash); }}>
      {r.busy ? T.checking : more ? T.more : T.check}
    </Button>
    {!r.nodeHost && stop}
    <DepositNodeChoice key={`${r.main}:${a.hash}`} recovery={r} hash={a.hash}
      statusId={r.nodeHost && (r.busy || r.error || r.stopped) ? description : undefined}
      onCheckFocus={active => { focused.current = active ? "search" : null; }} />
    {r.nodeHost && stop}
    {r.nodeHost && failure}
    <TransferReference hash={a.hash} />
    <details className="text-xs"><summary className="min-h-[44px] cursor-pointer">{T.details}</summary><p>{T.wallet}</p><code>{a.main}</code></details>
    <Link className="flex items-center min-h-[44px] text-text underline trade-focus font-semibold" to={WALLET.root}>{P.funds}</Link>{withdraw}
    <DepositRecoveryFile recovery={r} />
  </Card>;
}
