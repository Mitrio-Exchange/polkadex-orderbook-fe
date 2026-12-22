import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { formatDisplay } from "@orderbook/format";
import { useSettingsProvider } from "@orderbook/core/providers/public/settings";
import { useWaitingTrades } from "@orderbook/core/hooks/useWaitingTrades";
import { useSigningGate } from "@/lib/account/useSigningGate";
import { UnlockModal } from "@/components/account/UnlockModal";
import { WAITING_TRADES as T } from "@/copy/waitingTrades";
import { amountText } from "@/lib/trade/display";
import { WALLET } from "@/lib/routes/wallet";
import { HISTORY_TAB, historyLink } from "@/lib/routes/history";
import { STOP_TRADE } from "@/copy/stopTrade";
import type { WaitingTrade } from "@/lib/trade/waitingTrades";
import { waitingTradeCurrent } from "@/lib/trade/stopTrade";
import { StopWaitingTrade } from "./StopWaitingTrade";
import { venueMarketId } from "@orderbook/core/utils/orderbookService/venue/mapping";
import { indexerSetting } from "@/config/indexer";
import { FollowedOrderPanel } from "./FollowedOrderPanel";
import { CancelRecovery } from "./CancelRecovery";
import { useCancelRecovery } from "@orderbook/core/hooks/useCancelRecovery";

type Props = { marketId: string; base: string; quote: string; disabled?: boolean; onBusyChange?: (busy: boolean) => void };

export function WaitingTrades({ disabled = false, onBusyChange, ...props }: Props) {
  const [open, setOpen] = useState(false); const id = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const [managing, setManaging] = useState(false);
  const report = useRef(onBusyChange); report.current = onBusyChange;
  const reportBusy = useCallback((busy: boolean) => { setManaging(busy); report.current?.(busy); }, []);
  return <section aria-labelledby={`${id}-title`} className="border-t border-border pt-3 text-sm min-w-0">
    <h2 id={`${id}-title`} className="font-semibold">{T.title}</h2>
    <p className="text-xs text-muted mt-1">{T.intro}</p>
    <button ref={toggle} type="button" aria-expanded={open} aria-controls={`${id}-body`} disabled={disabled || managing}
      className="waiting-trade-action text-accent-2 underline py-2 disabled:opacity-50" onClick={() => setOpen(value => !value)}>{open ? T.hide : T.show}</button>
    <div id={`${id}-body`}>
      {open && (disabled ? <p>{T.finish}</p> :
        <FollowedOrderPanel market={venueMarketId(props.marketId)} visible={!managing} onForget={() => toggle.current?.focus()}>{onFollow =>
          <WaitingTradesGate {...props} onFollow={onFollow} onBusyChange={reportBusy} />}
        </FollowedOrderPanel>)}
    </div>
    <CancelRecovery disabled={disabled || managing} onEmpty={() => toggle.current?.focus()} />
  </section>;
}

type ListProps = Props & { onFollow?: (id: number) => void };

function WaitingTradesGate(props: ListProps) {
  const gate = useSigningGate();
  const help = useId();
  const draft = useId();
  const { onToogleConnectExtension } = useSettingsProvider();
  // Do not mount the private reader before the user opens the panel, or when
  // the selected wallet/key is unavailable. Unmounting consumes query abort.
  if (gate.issue) return <div className="space-y-2">
    <p id={help}>{gate.issue === "connect" ? T.connectHelp : T.keyHelp}</p>
    {gate.issue === "connect" ? <button type="button" aria-describedby={help}
      className="waiting-trade-action text-accent-2 underline" onClick={() => onToogleConnectExtension(true)}>{T.connect}</button>
      : <>
        <Link aria-describedby={`${help} ${draft}`} className="waiting-trade-action inline-flex items-center text-accent-2 underline" to={WALLET.accounts}>{T.device}</Link>
        <p id={draft} className="text-xs text-muted">{T.draft}</p>
      </>}
  </div>;
  return <WaitingTradesList {...props} gate={gate} />;
}

const pageSize = 10;

function WaitingTradesList({ marketId, base, quote, gate, onFollow, onBusyChange }: ListProps & { gate: ReturnType<typeof useSigningGate> }) {
  const { state: readState, query, refresh, identity } = useWaitingTrades(marketId);
  const recovery = useCancelRecovery();
  const savedFloor = recovery.attempts.reduce((seq, a) => Math.max(seq, a.reply?.seq ?? 0), 0);
  const [minimum, setMinimum] = useState({ identity: "", seq: 0 });
  const floor = Math.max(savedFloor, minimum.identity === identity ? minimum.seq : 0);
  const state = ["ready", "empty", "partialEmpty"].includes(readState) &&
    query.data && query.data.seq < floor ? "stale" : readState;
  const [selection, setSelection] = useState<{ identity: string; row: WaitingTrade } | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const selected = selection && selection.identity === identity ? selection.row : null;
  const managing = !!selected;
  const activeSelection = useRef(managing); activeSelection.current = managing;
  useEffect(() => { onBusyChange?.(managing); return () => onBusyChange?.(false); }, [managing, onBusyChange]);
  const [shown, setShown] = useState(pageSize);
  const firstNew = useRef<HTMLElement>(null);
  // Move into the new page only on expansion, never on a background refresh.
  useLayoutEffect(() => { firstNew.current?.focus(); }, [shown]);
  const status = useId();
  const draft = useId();
  const read = state === "ready" || state === "empty" || state === "partialEmpty";
  const notice = state === "ready" ? null : T[state];
  return <div ref={panel} role="group" aria-label={T.title} tabIndex={-1} className="space-y-3">
    <div role="status" id={status}>{notice && <p>{notice}</p>}</div>
    {read && query.data && <>
      <p className="text-xs text-muted">{T.checked}: <time dateTime={new Date(query.data.checkedAt).toISOString()}>
        {new Date(query.data.checkedAt).toISOString().replace("T", " ").replace(/\.\d{3}Z$/, " UTC")}
      </time></p>
      {!query.data.complete && <p className="text-sm">{T.partial}</p>}
      <div className="space-y-3 max-h-80 overflow-y-auto">
        {query.data.rows.slice(0, shown).map((row, index) => <section key={row.id}
          ref={index === shown - pageSize && shown > pageSize ? firstNew : undefined}
          tabIndex={-1} role="group" aria-label={T.trade(formatDisplay(row.id, { maxDecimals: 0 }))}
          className="rounded-lg border border-border p-3 space-y-2 [overflow-wrap:anywhere]">
          <h3 className="font-semibold">{row.side === "buy" ? T.buy(base) : T.sell(base)} <span className="text-xs text-muted">{T.trade(formatDisplay(row.id, { maxDecimals: 0 }))}</span></h3>
          <dl className="text-xs space-y-2">
            {row.progress && <>
              <div className="flex justify-between gap-2"><dt>{T.original}</dt><dd className="mono text-right">{amountText(row.progress.original, 38)} {base}</dd></div>
              <div className="flex justify-between gap-2"><dt>{T.filled}</dt><dd className="mono text-right">{amountText(row.progress.filled, 38)} {base}</dd></div>
            </>}
            <div className="flex justify-between gap-2"><dt>{T.remaining}</dt><dd className="mono text-right">{amountText(row.remaining, 38)} {base}</dd></div>
            <div className="flex justify-between gap-2"><dt>{T.price}</dt><dd className="mono text-right">{amountText(row.price, 38)} {quote}</dd></div>
            <div className="flex justify-between gap-2"><dt>{T.held}</dt><dd className="mono text-right">{amountText(row.held, 38)} {row.side === "buy" ? quote : base}</dd></div>
          </dl>
          {!row.progress && <p className="text-xs text-muted">{T.progressUnavailable}</p>}
          {onFollow && <button type="button" className="waiting-trade-action mr-3 text-accent-2 underline py-2 disabled:opacity-50"
            disabled={managing || !waitingTradeCurrent(row.id, query.data)} onClick={() => onFollow(row.id)}>{T.follow}</button>}
          <button type="button" className="waiting-trade-action text-accent-2 underline py-2 disabled:opacity-50"
            disabled={managing || query.isFetching || !!gate.unlockFor || recovery.loading || recovery.failed ||
              recovery.attempts.some(a => a.orderId === row.id && ["pending", "stopped"].includes(a.state)) || !waitingTradeCurrent(row.id, query.data)}
            onClick={event => { trigger.current = event.currentTarget; setSelection({ identity, row }); }}>{STOP_TRADE.stop}</button>
        </section>)}
      </div>
      {query.data.rows.length > shown && <button type="button" className="waiting-trade-action text-accent-2 underline py-1"
        onClick={() => setShown(n => n + pageSize)}>{T.more}</button>}
    </>}
    <button type="button" aria-describedby={notice ? status : undefined} className="waiting-trade-action text-accent-2 underline py-1 disabled:opacity-50 aria-disabled:opacity-50"
      disabled={!!gate.unlockFor || managing} aria-disabled={query.isFetching || undefined}
      onClick={() => {
        if (query.isFetching) return;
        if (state === "locked") void gate.run(refresh);
        else void refresh();
      }}>
      {query.isFetching ? T.checking : state === "locked" ? T.unlock : T.refresh}
    </button>
    {state === "access" && <Link aria-describedby={`${status} ${draft}`} className="waiting-trade-action flex items-center text-accent-2 underline" to={WALLET.accounts}>{T.device}</Link>}
    <p className="text-xs text-muted">{T.source}</p><p className="text-xs text-muted">{T.missing}</p>
    <div className="flex flex-wrap gap-3 text-xs">
      <Link aria-describedby={draft} className="waiting-trade-action flex items-center text-accent-2 underline" to={historyLink(HISTORY_TAB.open)}>{T.manage}</Link>
      {indexerSetting.state === "ready" && <Link aria-describedby={draft} className="waiting-trade-action flex items-center text-accent-2 underline" to={historyLink(HISTORY_TAB.orders)}>{T.history}</Link>}
    </div>
    <p id={draft} className="text-xs text-muted">{T.draft}</p>
    <UnlockModal open={!!gate.unlockFor} account={gate.pair} purpose={T.purpose} onClose={gate.onDismiss} onUnlocked={gate.onUnlocked} />
    {selected && <StopWaitingTrade key={`${identity}:${selected.id}`} row={selected} base={base} quote={quote}
      snapshot={query.data} readable={state === "ready" && !query.isFetching} onClose={seq => {
        if (seq !== undefined) setMinimum({ identity, seq: Math.max(minimum.identity === identity ? minimum.seq : 0, seq) });
        setSelection(null); void refresh();
        requestAnimationFrame(() => {
          if (activeSelection.current) return;
          if (trigger.current?.isConnected && !trigger.current.disabled) trigger.current.focus();
          else panel.current?.focus();
        });
      }} />}
  </div>;
}
