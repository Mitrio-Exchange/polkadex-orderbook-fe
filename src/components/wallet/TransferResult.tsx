import { Link } from "react-router-dom";
import type { ReactNode } from "react";
import { toast } from "sonner";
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
  if (contextMismatch) return <p role="status">{T.checkContext}</p>;
  return <div className="flex flex-col gap-2">
    <p role="status">{checking ? T.checking : state === "applied" ? T.applied : state === "failed" ? T.checkFailed : T.waiting}</p>
    {state === "applied" && !checking ? <><p className="text-xs text-muted">{T.reported}</p>{afterApplied}</>
      : <Button variant="secondary" disabled={checking} onClick={() => { void refresh(); }}>{T.check}</Button>}
  </div>;
}

export function TransferReference({ hash }: { hash: string }) {
  return <div className="text-xs">
    <p>{T.reference}</p><code className="select-all break-all">{hash}</code>
    <Button variant="secondary" onClick={async () => {
      try { await navigator.clipboard.writeText(hash); toast.success(T.copied); }
      catch { toast.error(T.copyFailed); }
    }}>{T.copy}</Button>
  </div>;
}

export function TransferResult({ result, back, scope, title = T.title, backLabel = T.again, busy = false, tab, afterApplied }: {
  result: TransferResultValue; back?: () => void; scope?: ReactNode; title?: string; backLabel?: string; busy?: boolean;
  /** The History tab this move appears on. Without it, a received send goes to withdrawals and anything else to deposits. */
  tab?: HistoryTab; afterApplied?: ReactNode;
}) {
  const { outcome } = result;
  const hash = "hash" in outcome ? outcome.hash : undefined;
  const message = outcome.state === "finalized" ? T.finalized : outcome.state === "requested" ? T.requested
    : outcome.state === "failed" ? T.failed : outcome.state === "refused" ? T.refused : T.unknown;
  return <Card className="p-5 flex flex-col gap-4 [overflow-wrap:anywhere]" aria-label={title}>
    <h2 className="text-lg font-bold">{title}</h2>
    <p>{T.summary(amountText(result.amount, 38), result.ticker)}</p>
    <p role="status">{message}</p>
    {outcome.state === "finalized" && (result.context
      ? <TradingUpdate key={hash} afterApplied={afterApplied} target={{ ...result.context, receipt: outcome }} />
      : <p role="status">{T.checkContext}</p>)}
    {outcome.state === "requested" && <p>{T.claim}</p>}
    {outcome.state === "requested" && <p>{T.claimFallback}</p>}
    {outcome.state === "unknown" && <p>{T.noRepeat}</p>}
    {hash && <TransferReference hash={hash} />}
    {scope ?? <p className="text-xs text-muted">{T.scope}</p>}
    <Link className="text-accent-2 font-semibold" to={WALLET.root}>{T.funds}</Link>
    {/* Lands on the list the result is about: a send is collected from the
        withdrawals tab, an add appears on the deposits tab (review of sprint 2). */}
    <Link className="text-accent-2 font-semibold" to={historyLink(tab ?? (outcome.state === "requested" ? HISTORY_TAB.withdrawals : HISTORY_TAB.deposits))}>{T.activity}</Link>
    {outcome.state !== "unknown" && back && <Button variant="secondary" disabled={busy} onClick={back}>{backLabel}</Button>}
  </Card>;
}
