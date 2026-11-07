import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { formatDisplay } from "@orderbook/format";
import { useSettingsProvider } from "@orderbook/core/providers/public/settings";
import { useWaitingTrades } from "@orderbook/core/hooks/useWaitingTrades";
import { useSigningGate } from "@/lib/account/useSigningGate";
import { UnlockModal } from "@/components/account/UnlockModal";
import { WAITING_TRADES as T } from "@/copy/waitingTrades";
import { amountText } from "@/lib/trade/display";
import { WALLET } from "@/lib/routes/wallet";

type Props = { marketId: string; base: string; quote: string; disabled?: boolean };

export function WaitingTrades({ disabled = false, ...props }: Props) {
  const [open, setOpen] = useState(false); const id = useId();
  return <section aria-labelledby={`${id}-title`} className="border-t border-border pt-3 text-sm min-w-0">
    <h2 id={`${id}-title`} className="font-semibold">{T.title}</h2>
    <p className="text-xs text-muted mt-1">{T.intro}</p>
    <button type="button" aria-expanded={open} aria-controls={`${id}-body`} disabled={disabled}
      className="text-accent-2 underline py-2 disabled:opacity-50" onClick={() => setOpen(value => !value)}>{open ? T.hide : T.show}</button>
    <div id={`${id}-body`}>
      {open && (disabled ? <p>{T.finish}</p> : <WaitingTradesGate key={props.marketId} {...props} />)}
    </div>
  </section>;
}

function WaitingTradesGate(props: Props) {
  const gate = useSigningGate();
  const { onToogleConnectExtension } = useSettingsProvider();
  // Do not mount the private reader before the user opens the panel, or when
  // the selected wallet/key is unavailable. Unmounting consumes query abort.
  if (gate.issue) return <div className="space-y-2">
    <p>{gate.issue === "connect" ? T.connectHelp : T.keyHelp}</p>
    {gate.issue === "connect" ? <button type="button" className="text-accent-2 underline" onClick={() => onToogleConnectExtension(true)}>{T.connect}</button>
      : <><Link className="text-accent-2 underline" to={WALLET.accounts}>{T.device}</Link><p className="text-xs text-muted">{T.draft}</p></>}
  </div>;
  return <WaitingTradesList {...props} gate={gate} />;
}

function WaitingTradesList({ marketId, base, quote, gate }: Props & { gate: ReturnType<typeof useSigningGate> }) {
  const { state, query, refresh } = useWaitingTrades(marketId);
  const [shown, setShown] = useState(10);
  const read = state === "ready" || state === "empty" || state === "partialEmpty";
  const notice = state === "ready" ? null : T[state];
  return <div className="space-y-3">
    <div role="status">{notice && <p>{notice}</p>}</div>
    {read && query.data && <>
      <p className="text-xs text-muted">{T.checked}: <time dateTime={new Date(query.data.checkedAt).toISOString()}>
        {new Date(query.data.checkedAt).toISOString().replace("T", " ").replace(/\.\d{3}Z$/, " UTC")}
      </time></p>
      {!query.data.complete && <p className="text-sm">{T.partial}</p>}
      <div className="space-y-3 max-h-80 overflow-y-auto">
        {query.data.rows.slice(0, shown).map(row => <section key={row.id} role="group" aria-label={T.trade(formatDisplay(row.id, { maxDecimals: 0 }))}
          className="rounded-lg border border-border p-3 space-y-2 [overflow-wrap:anywhere]">
          <h3 className="font-semibold">{row.side === "buy" ? T.buy(base) : T.sell(base)} <span className="text-xs text-muted">{T.trade(formatDisplay(row.id, { maxDecimals: 0 }))}</span></h3>
          <dl className="text-xs space-y-2">
            <div className="flex justify-between gap-2"><dt>{T.remaining}</dt><dd className="mono text-right">{amountText(row.remaining, 38)} {base}</dd></div>
            <div className="flex justify-between gap-2"><dt>{T.price}</dt><dd className="mono text-right">{amountText(row.price, 38)} {quote}</dd></div>
            <div className="flex justify-between gap-2"><dt>{T.held}</dt><dd className="mono text-right">{amountText(row.held, 38)} {row.side === "buy" ? quote : base}</dd></div>
          </dl>
        </section>)}
      </div>
      {query.data.rows.length > shown && <button type="button" className="text-accent-2 underline py-1" onClick={() => setShown(n => n + 10)}>{T.more}</button>}
    </>}
    <button type="button" className="text-accent-2 underline py-1 disabled:opacity-50" disabled={query.isFetching || !!gate.unlockFor}
      onClick={() => { if (state === "locked") void gate.run(refresh); else void refresh(); }}>
      {query.isFetching ? T.checking : state === "locked" ? T.unlock : T.refresh}
    </button>
    {state === "access" && <Link className="block text-accent-2 underline" to={WALLET.accounts}>{T.device}</Link>}
    <p className="text-xs text-muted">{T.source}</p><p className="text-xs text-muted">{T.missing}</p>
    <div className="flex flex-wrap gap-3 text-xs">
      <Link className="text-accent-2 underline" to={`${WALLET.activity}?tab=open`}>{T.manage}</Link>
      <Link className="text-accent-2 underline" to={`${WALLET.activity}?tab=orders`}>{T.history}</Link>
    </div>
    <p className="text-xs text-muted">{T.draft}</p>
    <UnlockModal open={!!gate.unlockFor} account={gate.pair} purpose={T.purpose} onClose={gate.onDismiss} onUnlocked={gate.onUnlocked} />
  </div>;
}
