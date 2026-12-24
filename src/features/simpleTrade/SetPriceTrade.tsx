import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useFunds, useSimpleOrder } from "@orderbook/core/hooks";
import { useOrderReadiness } from "@orderbook/core/hooks/useOrderReadiness";
import { useSettingsProvider } from "@orderbook/core/providers/public/settings";
import type { Market } from "@orderbook/core/utils/orderbookService";
import type { SimpleOrderResult } from "@orderbook/core/hooks/useSimpleOrder";
import { failureOf } from "@orderbook/core/utils/orderbookService/venue/service";
import { useIsConnected } from "@/lib/account/useIsConnected";
import { useSigningGate } from "@/lib/account/useSigningGate";
import { UnlockModal } from "@/components/account/UnlockModal";
import { OrderReadinessStatus } from "@/components/trading/OrderReadinessStatus";
import type { AdvancedDraft, SimpleDraft } from "@/lib/trade/draft";
import type { PriceDraft } from "@/lib/trade/priceDraft";
import { priceMarketKey, pricedFundsProblem } from "@/lib/trade/pricedOrder";
import { amountText } from "@/lib/trade/display";
import { depositLink } from "@/lib/routes/wallet";
import { HISTORY_TAB, historyLink } from "@/lib/routes/history";
import { PRICED_ORDER as T } from "@/copy/pricedOrder";
import { PRICE_DRAFT as P } from "@/copy/priceDraft";
import { SIMPLE_TRADE as S } from "@/copy/simpleTrade";
import { Button, Spinner } from "@/ui";
import { Sheet } from "@/ui/Sheet";
import { SetPriceHandoff } from "./SetPriceHandoff";
import { ResultBalances } from "./ResultBalances";
import { uncertainResult, type TradeFailure } from "./messages";
import { pricedResult } from "./pricedResult";
import { DeviceTradeHelp } from "./DeviceTradeHelp";
import { canEditDeviceFailure, deviceFailureProblem } from "@/lib/trade/deviceProblem";

type Ready = Extract<PriceDraft, { kind: "ready" }>;
type Review = { market: Market; key: string; quote: Ready };
type Stage = { at: "edit" } | { at: "review"; review: Review } | { at: "sending"; review: Review }
  | { at: "result"; review: Review; result: SimpleOrderResult | { error: TradeFailure } };

/** The chosen-price path shares signing, nonce coordination and durable recovery
 * with Simple's instant trade. Only the approved review can start a write.
 */
export function SetPriceTrade({ market, source, replaces, onClose, onDone, onApply }: {
  market: Market | undefined; source: SimpleDraft; replaces: boolean;
  onClose: () => void; onDone: () => void; onApply: (draft: AdvancedDraft) => void;
}) {
  const funds = useFunds(), send = useSimpleOrder(), gate = useSigningGate();
  const connected = useIsConnected(), readiness = useOrderReadiness(!!market);
  const { onToogleConnectExtension } = useSettingsProvider();
  const [input, setInput] = useState({ typed: source.typed, price: "" });
  const [purpose, setPurpose] = useState<string>(T.purpose);
  const [stage, setStage] = useState<Stage>({ at: "edit" });
  const mounted = useRef(false), submitting = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const buy = source.side === "buy";
  const asset = buy ? market?.quoteAsset : market?.baseAsset;
  const readProblem = funds.tradingBalanceState === "failed" ? deviceFailureProblem(failureOf(funds.tradingBalanceError)) : null;
  const deviceProblem = gate.issue ?? readProblem;
  const free = connected && funds.tradingBalanceState === "ready"
    ? funds.balances.find(row => row.asset?.id === asset?.id)?.freeText ?? null : null;
  const problem = (quote: Ready | null) => !connected ? T.connect
    : pricedFundsProblem(quote?.pay ?? "0", free) === "unknown" ? T.funds
    : quote && pricedFundsProblem(quote.pay, free) === "short" ? T.short(amountText(free!, 38, "down"), asset?.ticker ?? "") : null;
  const changed = stage.at === "review" && stage.review.key !== priceMarketKey(market);
  const allowed = stage.at === "review" && !changed && connected && !deviceProblem && !problem(stage.review.quote);
  // Unlock callbacks must consult the current render, not the render that opened them.
  const latest = useRef({ stage, allowed }); latest.current = { stage, allowed };
  const confirm = (review: Review) => {
    if (!latest.current.allowed || !readiness.canSubmit() || submitting.current) return;
    setPurpose(T.purpose);
    void gate.run(async () => {
      const current = latest.current;
      if (!mounted.current || submitting.current || !current.allowed || !readiness.canSubmit() ||
        current.stage.at !== "review" || current.stage.review !== review) return;
      submitting.current = true;
      setStage({ at: "sending", review });
      try {
        const result = await send.mutateAsync({ market: review.market, ...review.quote.draft, tif: "gtc" });
        if (mounted.current) setStage({ at: "result", review, result });
      } catch (error) {
        if (mounted.current) setStage({ at: "result", review, result: { error: failureOf(error) } });
      }
      // A result cannot be confirmed again. Only explicit editing starts a new review.
    });
  };
  const edit = () => { gate.onDismiss(); submitting.current = false; setStage({ at: "edit" }); };
  const checkFunds = () => {
    setPurpose(T.checkPurpose);
    void gate.run(async () => { if (mounted.current) await funds.refreshTradingBalance(); });
  };
  const controls = (quote: Ready | null) => <>
    <DeviceTradeHelp issue={deviceProblem} fromNode={!gate.issue && !!readProblem} onCheckFunds={checkFunds} />
    {!deviceProblem && problem(quote) && <p role="alert" className="text-sm text-failure">{problem(quote)}</p>}
    {!connected ? <Button full onClick={() => onToogleConnectExtension(true)}>{T.connect}</Button> : !deviceProblem && <>
      {problem(quote) && <Button full variant="secondary" onClick={checkFunds}>{T.checkFunds}</Button>}
      {quote && pricedFundsProblem(quote.pay, free) === "short" && <Link className="text-accent-2 underline" to={depositLink(asset?.id)}>{T.addFunds}</Link>}
    </>}
    <OrderReadinessStatus readiness={readiness} />
  </>;
  const unlocking = gate.unlockFor !== null;
  const figure = (value: string, coin: string) => `${amountText(value, 38, "down")} ${coin}`;

  return <>
    {stage.at === "edit" ? <fieldset disabled={unlocking} className="contents">
      <SetPriceHandoff market={market} source={{ ...source, typed: input.typed }} initialPrice={input.price}
        replaces={replaces} onClose={() => { if (!unlocking) onClose(); }} onApply={onApply}
        tradeControls={controls} reviewDisabled={quote => !readiness.ready || !!deviceProblem || !!problem(quote)}
        onReview={(quote, values) => {
          if (!market || !connected || deviceProblem || problem(quote) || !readiness.canSubmit()) return;
          setInput(values);
          // Copy the rules so an in-place catalogue update cannot mutate the approval.
          setStage({ at: "review", review: { quote, key: priceMarketKey(market), market: { ...market,
            baseAsset: { ...market.baseAsset }, quoteAsset: { ...market.quoteAsset }, orderTerms: market.orderTerms && { ...market.orderTerms } } } });
        }} />
    </fieldset> : <Sheet open label={stage.at === "result" ? T.resultTitle : T.reviewTitle}
      onClose={stage.at === "sending" || unlocking ? undefined : stage.at === "review" ? edit : onDone}>
      <div className="flex flex-col gap-4 max-h-[75dvh] overflow-y-auto overscroll-contain [overflow-wrap:anywhere]">
        {stage.at === "sending" ? <><Spinner /><p role="status">{T.sending}</p></> : stage.at === "review" ? <>
          <h2 className="text-lg font-semibold">{T.reviewTitle}</h2>
          <dl className="grid grid-cols-[1fr_auto] gap-3 text-sm">
            <dt>{T.quantity}</dt><dd className="mono text-right">{figure(stage.review.quote.draft.amount, stage.review.market.baseAsset.ticker)}</dd>
            <dt>{T.price}</dt><dd className="mono text-right">{figure(stage.review.quote.draft.price, stage.review.market.quoteAsset.ticker)}</dd>
            <dt>{buy ? P.pay : P.value}</dt><dd className="mono text-right">{figure(stage.review.quote.value, stage.review.market.quoteAsset.ticker)}</dd>
          </dl>
          <div className="text-sm text-muted space-y-2"><p>{buy ? P.buyRule : P.sellRule}</p><p>{T.priceNote}</p><p>{P.timing}</p><p>{T.held}</p><p>{P.fees}</p></div>
          <fieldset disabled={unlocking} className="flex flex-col gap-3">
            {changed ? <p role="alert" className="text-sm text-failure">{T.changed}</p> : controls(stage.review.quote)}
            <Button full disabled={!allowed || !readiness.ready} onClick={() => confirm(stage.review)}>{T.confirm}</Button>
            <Button full variant="secondary" onClick={edit}>{T.edit}</Button>
          </fieldset>
        </> : <PricedResult stage={stage} side={source.side} onDone={onDone} onEdit={edit} />}
      </div>
    </Sheet>}
    <UnlockModal open={unlocking} account={gate.pair} purpose={purpose}
      onClose={gate.onDismiss} onUnlocked={gate.onUnlocked} />
  </>;
}

function PricedResult({ stage, side, onDone, onEdit }: {
  stage: Extract<Stage, { at: "result" }>; side: "buy" | "sell"; onDone: () => void; onEdit: () => void;
}) {
  const { result, review } = stage;
  const view = pricedResult(result, side, { base: review.market.baseAsset.ticker, quote: review.market.quoteAsset.ticker, basePlaces: 38, quotePlaces: 38 });
  const waiting = !("error" in result) && result.outcome === "resting";
  const uncertain = uncertainResult(result) || (waiting && view.tone === "warn");
  const deviceProblem = "error" in result ? deviceFailureProblem(result.error) : null;
  return <>
    <h2 className="text-lg font-semibold">{T.resultTitle}</h2>
    <div role="status" className="space-y-2 text-sm"><p>{view.headline}</p>{view.detail && <p>{view.detail}</p>}
      {!uncertain && !("error" in result) && <p className="text-muted">{T.snapshot}</p>}
      {waiting && !uncertain && <p className="text-muted">{T.heldResult}</p>}
    </div>
    <DeviceTradeHelp issue={deviceProblem} fromNode showMessage={false} />
    {!("error" in result) && !uncertain && result.balanceTarget && <ResultBalances target={result.balanceTarget} />}
    <Link className="text-accent-2 underline" to={historyLink(HISTORY_TAB.orders, { check: uncertain })}>{T.orders}</Link>
    <Button full onClick={onDone}>{S.done}</Button>
    {view.tone === "bad" && (!deviceProblem || canEditDeviceFailure(deviceProblem)) && <Button full variant="secondary" onClick={onEdit}>{T.edit}</Button>}
  </>;
}
