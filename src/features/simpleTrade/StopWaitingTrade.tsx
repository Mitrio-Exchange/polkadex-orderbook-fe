import { useRef } from "react";
import { formatDisplay } from "@orderbook/format";
import { useStopWaitingTrade } from "@orderbook/core/hooks/useStopWaitingTrade";
import { useSigningGate } from "@/lib/account/useSigningGate";
import { UnlockModal } from "@/components/account/UnlockModal";
import { Sheet } from "@/ui/Sheet";
import { Button } from "@/ui";
import { STOP_TRADE as T } from "@/copy/stopTrade";
import { WAITING_TRADES as W } from "@/copy/waitingTrades";
import { amountText } from "@/lib/trade/display";
import { waitingTradeCurrent } from "@/lib/trade/stopTrade";
import type { WaitingTrade, WaitingTrades } from "@/lib/trade/waitingTrades";

export function StopWaitingTrade({ row, base, quote, snapshot, readable, onClose }: {
  row: WaitingTrade; base: string; quote: string; snapshot?: WaitingTrades; readable: boolean; onClose: (seq?: number) => void;
}) {
  const gate = useSigningGate();
  const latest = useRef({ snapshot, readable }); latest.current = { snapshot, readable };
  const canSend = () => {
    const { snapshot, readable } = latest.current;
    if (!readable || !waitingTradeCurrent(row.id, snapshot)) return false;
    const current = snapshot?.rows.find(trade => trade.id === row.id);
    return current?.remaining === row.remaining && current.held === row.held &&
      current.price === row.price && current.side === row.side;
  };
  const { stage, send } = useStopWaitingTrade(row.id, canSend);
  const held = !!gate.unlockFor; const busy = stage.at === "sending" || held;
  const close = () => { gate.onDismiss(); onClose(stage.at === "result" ? stage.seq : undefined); };
  return <>
    <Sheet open label={T.title} onClose={busy ? undefined : close}>
      <div className="space-y-4">
        <h2 className="font-semibold">{T.title}</h2>
        <p>{row.side === "buy" ? W.buy(base) : W.sell(base)}: {W.trade(formatDisplay(row.id, { maxDecimals: 0 }))}</p>
        {stage.at !== "result" && <dl className="text-sm space-y-2">
          <div className="flex justify-between gap-2"><dt>{W.remaining}</dt><dd>{amountText(row.remaining, 38)} {base}</dd></div>
          <div className="flex justify-between gap-2"><dt>{W.price}</dt><dd>{amountText(row.price, 38)} {quote}</dd></div>
          <div className="flex justify-between gap-2"><dt>{W.held}</dt><dd>{amountText(row.held, 38)} {row.side === "buy" ? quote : base}</dd></div>
        </dl>}
        {stage.at === "review" ? <>
          <p>{T.note}</p><p>{T.race}</p>
          {!canSend() && <p role="alert">{T.changed}</p>}
          {gate.blocked && <p role="alert">{gate.blocked}</p>}
          <Button full disabled={held || !!gate.issue || !canSend()} onClick={() => { void gate.run(send); }}>{T.confirm}</Button>
          <Button full variant="secondary" disabled={held} onClick={close}>{T.back}</Button>
        </> : stage.at === "sending" ? <p role="status">{T.sending}</p> : <>
          <p role="status">{stage.storageMessage ?? T[stage.result]}</p>
          {stage.result === "missing" && <p>{T.missingHelp}</p>}
          {stage.result === "stopped" && <p>{T.balance}</p>}
          {!stage.storageMessage && <p className="text-xs text-muted">{T.source}</p>}
          <Button full onClick={close}>{T.done}</Button>
        </>}
      </div>
    </Sheet>
    <UnlockModal open={held} account={gate.pair} purpose={T.purpose} onClose={gate.onDismiss} onUnlocked={gate.onUnlocked} />
  </>;
}
