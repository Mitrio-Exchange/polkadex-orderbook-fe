import { lazy, Suspense, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { RiArrowDownDoubleLine } from "@remixicon/react";
import { Link, useNavigate } from "react-router-dom";
import { useSimpleBook, useFunds, useSimpleOrder } from "@orderbook/core/hooks";
import { useOrderReadiness, type OrderReadinessView } from "@orderbook/core/hooks/useOrderReadiness";
import { OrderReadinessStatus } from "@/components/trading/OrderReadinessStatus";
import { useSettingsProvider } from "@orderbook/core/providers/public/settings";
import { useProfile } from "@orderbook/core/providers/user/profile";
import { numberText } from "@orderbook/core/utils/orderbookService/venue/units";
import { failureOf } from "@orderbook/core/utils/orderbookService/venue/service";
import type { Market } from "@orderbook/core/utils/orderbookService";
import type { SimpleOrderResult } from "@orderbook/core/hooks/useSimpleOrder";

import { Button, Card, Spinner, cn } from "@/ui";
import { Sheet } from "@/ui/Sheet";
import { TERMS } from "@/copy/terms";
import { FUNDS } from "@/copy/funds";
import { SIMPLE_TRADE as T } from "@/copy/simpleTrade";
import { PRICE_DRAFT } from "@/copy/priceDraft";
import { DEVICE_TRADE } from "@/copy/deviceTrade";
import { canEditDeviceFailure, deviceFailureProblem, type DeviceProblem } from "@/lib/trade/deviceProblem";
import { useIsConnected } from "@/lib/account/useIsConnected";
import { useSigningGate } from "@/lib/account/useSigningGate";
import { UnlockModal } from "@/components/account/UnlockModal";
import { normaliseTypedAmount } from "@/lib/amount/typedAmount";
import { amountForShare, simpleQuote, type Quote, type QuoteInput } from "@/lib/trade/simpleQuote";
import { amountText } from "@/lib/trade/display";
import { displayPlaces } from "@/config/display";
import { SIMPLE_GUARD_BPS as GUARD_BPS } from "@/config/trading";
import { UNKNOWN_FIGURE, tickerChange, tickerNumber } from "@/lib/trading/tickerDisplay";
import { depositLink, TRADE, WALLET } from "@/lib/routes/wallet";
import { HISTORY_TAB, historyLink } from "@/lib/routes/history";
import { fundingContext, fundingShortfall, fundingState, type FundingDraft } from "@/lib/wallet/fundingDraft";
import { addText } from "@/lib/wallet/onTheWay";
import { venueConfig } from "@/config/venue";
import type { SimpleDraft } from "@/lib/trade/draft";

import { actionLabel, fieldLine, resultView, reviewLines, uncertainResult, type Coins, type TradeFailure } from "./messages";
import { ResultBalances } from "./ResultBalances";
import { DeviceTradeHelp } from "./DeviceTradeHelp";
import { useFundingTracker } from "./useFundingTracker";
import { FundedTradeCheck } from "./FundedTradeCheck";
import { RecentPrices } from "./RecentPrices";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import { RECENT_PRICES } from "@/copy/recentPrices";
import { WaitingTrades } from "./WaitingTrades";
import { WAITING_TRADES } from "@/copy/waitingTrades";

const FundingForm = lazy(async () => ({ default: (await import("@/components/wallet/TransferForm")).TransferForm }));
const RestoredTracker = lazy(async () => ({ default: (await import("@/components/wallet/RestoredFundingTracker")).RestoredFundingTracker }));
const CHIPS = [25, 50, 75, 100] as const;

type Side = "buy" | "sell";
type Failure = TradeFailure;
type Stage =
  | { at: "form" }
  | { at: "funding"; draft: FundingDraft; scope: string }
  | { at: "review"; quote: Extract<Quote, { kind: "ok" }>; fundedScope?: string }
  | { at: "sending" }
  | { at: "result"; result: SimpleOrderResult | { error: Failure } };

/** A balance the app has read, as exact text; null when it is not known (P5: never a fake zero). */
const freeText = (balances: { asset: { id: string }; free: number; freeText?: string }[], assetId: string | undefined): string | null => {
  const b = balances.find((x) => x.asset?.id === assetId);
  if (!b || !Number.isFinite(b.free)) return null;
  // Exact text from the venue where there is one: a float can round a balance up past what it holds.
  return b.freeText ?? numberText(b.free);
};

/**
 * The Simple view of a market: spend first, one amount, one button (docs/UX.md 2.1, 2.2).
 * The review and the result are sheets over this screen, so Back returns exactly here.
 */
/** A market as the markets list carries it: the market plus its ticker figures. */
type ListedMarket = Market & { last?: string | number | null; price_change_percent_num?: number | null };

function quoteAtBalance(market: ListedMarket | undefined, side: Side, amount: string | null,
  available: string | null, book: QuoteInput["book"]): Quote {
  if (!market) return { kind: "loading" };
  if (amount === null) return { kind: "invalid" };
  return simpleQuote({
    side,
    amount,
    available,
    book,
    market: {
      tick: numberText(market.price_tick_size) ?? "0",
      lot: numberText(market.qty_step_size) ?? "0",
      minNotional: market.minNotionalText ?? numberText(market.minVolume) ?? "0",
      takerFeeBps: market.takerFeeBps ?? null,
    },
    guardBps: GUARD_BPS,
  });
}

export function SimpleTrade({ market, onAdvanced, onSetPrice, draft, setDraft, onBusyChange, pauseReads = false }: {
  market: ListedMarket | undefined; onAdvanced: () => void;
  onSetPrice?: () => void;
  draft: SimpleDraft; setDraft: Dispatch<SetStateAction<SimpleDraft>>; onBusyChange?: (busy: boolean) => void;
  pauseReads?: boolean;
}) {
  const navigate = useNavigate();
  const { onToogleConnectExtension } = useSettingsProvider();
  const connected = useIsConnected();
  const { selectedAddresses: { mainAddress, tradeAddress } } = useProfile();
  const gate = useSigningGate();
  const funds = useFunds({ onTheWay: "deposits" });
  const { balances } = funds;
  const readProblem = funds.tradingBalanceState === "failed" ? deviceFailureProblem(failureOf(funds.tradingBalanceError)) : null;
  const deviceProblem = gate.issue ?? readProblem;
  const [unlockPurpose, setUnlockPurpose] = useState<string>(T.unlockPurpose);
  const unlockToCheck = (check: () => Promise<void>) => {
    setUnlockPurpose(DEVICE_TRADE.fundsPurpose);
    void gate.run(check);
  };
  const checkFunds = () => unlockToCheck(async () => { await funds.refreshTradingBalance(); });
  const prices = useSimpleBook(market?.id);
  const book = prices.levels;
  const readiness = useOrderReadiness(!!market);

  const { side, typed } = draft;
  const sideId = useId();
  const tabs = useRef<Record<Side, HTMLButtonElement | null>>({ buy: null, sell: null });
  const setSide = (side: Side) => setDraft((current) => ({ ...current, side }));
  const setTyped = (typed: string) => setDraft((current) => ({ ...current, typed }));
  const [stage, setStage] = useState<Stage>({ at: "form" });
  const [stopBusy, setStopBusy] = useState(false);
  const current = useRef({ stage, deviceProblem }); current.current = { stage, deviceProblem };
  const config = venueConfig.ok ? venueConfig.config : null;
  const trackerScope = connected && mainAddress && tradeAddress && config && market?.baseAsset && market.quoteAsset
    ? JSON.stringify([mainAddress, tradeAddress, config, market.id, market.baseAsset.id, market.quoteAsset.id]) : null;
  const tracker = useFundingTracker(trackerScope, draft, setDraft);
  const tradeBusy = stage.at !== "form" || !!tracker.restored || gate.unlockFor !== null;
  const busy = tradeBusy || stopBusy;
  const report = useRef(onBusyChange); report.current = onBusyChange;
  useEffect(() => { report.current?.(busy); return () => report.current?.(false); }, [busy]);
  // Set when the main button is pressed with nothing sendable, so the field says why (UX learnings 5.6).
  const [tried, setTried] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  // A background refresh can remove Retry prices while a keyboard user is on it.
  const retryButton = useRef<HTMLButtonElement | null>(null);
  const trackRetry = useCallback((node: HTMLButtonElement | null) => {
    if (!node && retryButton.current === document.activeElement) field.current?.focus();
    retryButton.current = node;
  }, []);
  const submitting = useRef(false);

  const coins: Coins = {
    base: market?.baseAsset?.ticker ?? "",
    quote: market?.quoteAsset?.ticker ?? "",
    basePlaces: displayPlaces(market?.baseAsset?.ticker, market?.baseAsset?.decimal),
    quotePlaces: displayPlaces(market?.quoteAsset?.ticker, market?.quoteAsset?.decimal),
  };
  const payAsset = side === "buy" ? market?.quoteAsset : market?.baseAsset;
  const payCoin = side === "buy" ? coins.quote : coins.base;
  const payPlaces = side === "buy" ? coins.quotePlaces : coins.basePlaces;
  const available = connected && funds.tradingBalanceState === "ready" ? freeText(balances as never, payAsset?.id) : null;
  const balanceLabel = !connected ? "" : funds.tradingBalanceState === "stale" ? FUNDS.exchangeStale
    : available === null ? T.balanceUnknown : T.youHave(amountText(available, payPlaces, "down"), payCoin);
  const amount = normaliseTypedAmount(typed);
  const shortfall = fundingShortfall(amount, available);
  // Coins the network has and the exchange has not added yet are not missing. Null: not known.
  const toExchange = funds.onTheWay?.toExchange ?? null, reading = funds.onTheWay?.reading ?? false;
  const coming = !toExchange ? null : toExchange.has(payAsset?.id ?? "") ? toExchange.get(payAsset?.id ?? "")! : "0";
  const missing = coming === null ? null : fundingShortfall(amount, addText(available, coming));
  const fundingScope = JSON.stringify([connected, mainAddress, tradeAddress, config, market?.id, payAsset?.id, side, typed]);
  const funding = stage.at === "funding" && stage.scope === fundingScope ? stage.draft : null;
  const [fundingBusy, setFundingBusy] = useState(false);
  const expiredReview = stage.at === "review" && !!stage.fundedScope && stage.fundedScope !== fundingScope;
  useEffect(() => {
    if ((stage.at === "funding" && !funding) || expiredReview) setStage({ at: "form" });
  }, [stage, funding, expiredReview]);
  // A later successful poll must not revive an approval across a lost book.
  useEffect(() => {
    if (stage.at !== "review" || book) return;
    if (gate.unlockFor !== null) gate.onDismiss();
    setStage({ at: "form" });
  }, [stage, book, gate.unlockFor, gate.onDismiss]);

  const addFunds = () => {
    const state = fundingState(fundingContext(mainAddress, config), payAsset?.id ?? "", missing);
    if (market && state) setStage({ at: "funding", scope: fundingScope, draft: state.addFunds });
    else navigate(depositLink(payAsset?.id), { state });
  };

  const quote = useMemo(() => quoteAtBalance(market, side, amount, available, book), [market, side, amount, available, book]);
  const reviewFundedTrade = (availableNow: string) => {
    if (!funding || current.current.stage !== stage || deviceProblem || !readiness.canSubmit()) return false;
    const fresh = quoteAtBalance(market, side, amount, availableNow, prices.readCurrent());
    if (fresh.kind !== "ok") return false;
    tracker.clear();
    setStage({ at: "review", quote: fresh, fundedScope: fundingScope });
    return true;
  };

  const line =
    fieldLine(quote, side, coins) ?? (tried && quote.kind === "empty" ? { text: T.typeANumber, blocks: true } : null);
  const needsPrices = quote.kind === "loading";
  const invalid = !needsPrices && Boolean(line?.blocks);
  const belowMinimum = quote.kind === "below-min" || quote.kind === "below-lot";
  const ready = quote.kind === "ok" && !line?.blocks;
  // People write amounts their own way; when we had to read separators, say how we read it.
  const readBack = amount && /[,\s]/.test(typed) ? T.readAs(amountText(amount, payPlaces, "nearest")) : null;

  const press = () => {
    if (stopBusy || deviceProblem || !readiness.canSubmit()) return;
    if (ready && quote.kind === "ok") {
      const fresh = quoteAtBalance(market, side, amount, available, prices.readCurrent());
      if (fresh.kind !== "ok") {
        setTried(true);
        field.current?.focus();
        return;
      }
      setStage({ at: "review", quote: fresh });
      return;
    }
    // The button stays pressable and answers with the reason, at the field (UX learnings 5.6).
    setTried(true);
    field.current?.focus();
  };

  const send = useSimpleOrder();

  // A failed read can race a click or a deferred unlock. Never replace the
  // order the user reviewed with new terms when the book recovers.
  const checkPrices = () => {
    if (prices.readCurrent()) return true;
    setStage({ at: "form" });
    return false;
  };

  const confirm = (q: Extract<Quote, { kind: "ok" }>) => {
    if (deviceProblem || expiredReview || !readiness.canSubmit() || !checkPrices()) return;
    setUnlockPurpose(T.unlockPurpose);
    return gate.run(async () => {
      if (submitting.current || current.current.deviceProblem || current.current.stage.at !== "review" ||
        current.current.stage.quote !== q || !readiness.canSubmit() || !checkPrices()) return;
      submitting.current = true;
      setStage({ at: "sending" });
      try {
        if (!market) throw new Error(T.notTradable);
        const result = await send.mutateAsync({
          market,
          side: side === "buy" ? "Bid" : "Ask",
          type: "LIMIT",
          price: q.limitPrice,
          amount: q.qty,
          tif: "ioc",
        });
        setStage({ at: "result", result });
      } catch (e) {
        setStage({ at: "result", result: { error: failureOf(e) } });
      } finally {
        submitting.current = false;
      }
    });
  };

  const finish = (again: boolean) => {
    gate.onDismiss();
    setStage({ at: "form" });
    setTried(false);
    if (!again) setTyped("");
  };

  const editAmount = () => {
    finish(true);
    field.current?.focus();
  };

  const closeFunding = () => { tracker.clear(); setStage({ at: "form" }); };
  const change = tickerChange(market?.price_change_percent_num);
  const last = tickerNumber(market?.last);

  return (
    <div className="flex-1 w-full flex justify-center items-start sm:items-center p-[clamp(4px,32px-1rem,16px)]">
      <Card className="w-full min-w-0 max-w-md p-[clamp(4px,36px-1rem,20px)] flex flex-col gap-4">
        <header className="flex flex-wrap items-end justify-between">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <div className="text-sm text-muted">{coins.base}</div>
            {last !== UNKNOWN_FIGURE && <div className="text-3xl font-bold mono">
              {last}
              <span className="text-base font-semibold text-muted ml-1.5">{coins.quote}</span>
            </div>}
          </div>
          {/* Nothing, not a hyphen, when the 24-hour change is not known (#52):
              the venue sends none yet, and a lone hyphen by the price reads as a fault. */}
          {change.tone !== "unknown" && <span className={cn("text-sm font-semibold mono", change.tone === "up" ? "text-up" : change.tone === "down" ? "text-down" : "text-muted")}>
            {change.text}
          </span>}
        </header>

        {market && <ErrorBoundary key={market.id} label={RECENT_PRICES.title}>
          <RecentPrices marketId={market.id} base={coins.base} quote={coins.quote} />
        </ErrorBoundary>}

        <fieldset disabled={stopBusy || stage.at === "funding" || !!tracker.restored} className="contents">
        <div role="tablist" aria-label={T.chooseSide} className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,6rem),1fr))] bg-surface-2 border border-border rounded-xl p-1">
          {(["buy", "sell"] as const).map((s) => (
            <button
              key={s}
              ref={(node) => { tabs.current[s] = node; }}
              role="tab"
              id={`${sideId}-${s}`}
              aria-controls={`${sideId}-amount`}
              tabIndex={side === s ? 0 : -1}
              onKeyDown={(event) => {
                if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
                let next: Side;
                switch (event.key) {
                  case "Home": next = "buy"; break;
                  case "End": next = "sell"; break;
                  case "ArrowLeft":
                  case "ArrowRight": next = s === "buy" ? "sell" : "buy"; break;
                  default: return;
                }
                event.preventDefault();
                setSide(next);
                tabs.current[next]?.focus();
              }}
              aria-selected={side === s}
              onClick={() => setSide(s)}
              className={cn(
                // Leave the phone navigation and outline clear. Switch both colours together.
                "py-2.5 rounded-lg text-sm font-semibold motion-safe:transition-shadow max-md:scroll-mb-[calc(40dvh+4px)]",
                side === s
                  ? cn("primary-action text-on-action", s === "buy" ? "bg-up" : "bg-down")
                  : "text-muted hover:text-text"
              )}
            >
              {s === "buy" ? T.buy : T.sell}
            </button>
          ))}
        </div>

        <section
          role="tabpanel"
          id={`${sideId}-amount`}
          aria-labelledby={`${sideId}-${side}`}
          className="bg-surface-2 border border-border rounded-xl p-[clamp(4px,32px-1rem,16px)] flex flex-col gap-3"
        >
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">{side === "buy" ? T.youPay : T.youSell}</span>
            <span className="flex flex-wrap items-center gap-2">
              <input
                ref={field}
                inputMode="decimal"
                autoComplete="off"
                value={typed}
                onChange={(e) => {
                  setTyped(e.target.value);
                  setTried(false);
                }}
                placeholder="0"
                aria-invalid={invalid}
                aria-describedby={`${sideId}-amount-line`}
                className="flex-[1_1_5ch] min-w-0 max-w-full bg-transparent text-3xl font-bold mono simple-amount placeholder:text-muted"
              />
              <span className="text-lg font-semibold">{payCoin}</span>
            </span>
          </label>
          <div className="text-xs text-muted">
            {balanceLabel}
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,3rem),1fr))] gap-2">
            {CHIPS.map((p) => (
              <button
                key={p}
                type="button"
                disabled={available === null}
                onClick={() => setTyped(amountForShare(available, p, payPlaces) ?? "")}
                className="py-2 rounded-lg border border-border text-xs font-semibold hover:border-accent disabled:opacity-40"
              >
                {p === 100 ? T.max : `${p}%`}
              </button>
            ))}
          </div>
          <div className="border-t border-border pt-3 flex flex-wrap items-baseline justify-between">
            <span className="text-xs text-muted">{T.youGet}</span>
            <span className="text-lg font-semibold mono" aria-live="polite">
              {quote.kind === "ok"
                ? T.about(amountText(quote.get, side === "buy" ? coins.basePlaces : coins.quotePlaces, "down"), side === "buy" ? coins.base : coins.quote)
                : ""}
            </span>
          </div>
        </section>

        <div id={`${sideId}-amount-line`} className="text-sm min-h-[1.25rem] flex flex-col gap-1">
          {readBack && <span className="text-muted">{readBack}</span>}
          {needsPrices && prices.failed ? (
            <>
              <span role="alert" className="text-failure">{T.pricesUnavailable}</span>
              <button type="button" ref={trackRetry} className="self-start min-h-[44px] max-w-full text-text underline [overflow-wrap:anywhere]"
                onClick={() => { field.current?.focus(); prices.retry(); }}>
                {T.retryPrices}
              </button>
            </>
          ) : line && (
            <span role={needsPrices ? "status" : invalid ? "alert" : undefined} className={belowMinimum
              ? "border-l-2 border-attention/45 pl-2 text-text"
              : invalid ? "text-failure" : "text-muted"}>
              {line.text}
            </span>
          )}
        </div>

        <div className="text-xs text-muted flex flex-col gap-1">
          {quote.kind === "ok" &&
            (quote.fee === null
              ? <span>{T.feeUnknown}</span>
              : <span>{T.feeLine(amountText(quote.fee, side === "buy" ? coins.basePlaces : coins.quotePlaces, "up"), side === "buy" ? coins.base : coins.quote)}</span>)}
          <details>
            <summary className="cursor-pointer min-h-[44px] py-3">{T.guardLine(String(GUARD_BPS / 100))}</summary>
            <span>{T.guardMore}</span>
          </details>
        </div>

        <OrderReadinessStatus readiness={readiness} />
        {connected && shortfall !== null && coming !== "0" && (toExchange || !reading) && <p role="status" className="text-sm text-muted">
          {coming === null ? T.onTheWayUnknown(payCoin) : T.onTheWay(amountText(coming, payPlaces, "down"), payCoin)}
        </p>}
        {connected && shortfall !== null && coming !== null && missing === null && <p className="text-sm text-muted">{T.waitForIt}</p>}
        {!connected ? (
          <Button full size="lg" onClick={() => onToogleConnectExtension(true)}>
            {T.connect}
          </Button>
        ) : available !== null && (Number(available) === 0 || shortfall !== null) ? (
          <Button full size="lg" onClick={addFunds}>
            {T.addFunds}
          </Button>
        ) : (
          <Button
            full
            size="lg"
            variant={side}
            disabled={!readiness.ready || !!deviceProblem}
            aria-disabled={!ready || !readiness.ready || !!deviceProblem}
            className={cn(!ready && "opacity-60")}
            onClick={press}
          >
            {quote.kind === "ok" ? actionLabel(quote, side, coins) : side === "buy" ? T.buyButton(coins.base) : T.sellButton(coins.base)}
          </Button>
        )}
        {stage.at === "form" && !tracker.restored && <DeviceTradeHelp issue={deviceProblem} fromNode={!gate.issue && !!readProblem} onCheckFunds={checkFunds} />}

        <div className="flex flex-wrap justify-between text-sm">
          {onSetPrice && <button type="button" className="text-muted hover:text-text disabled:opacity-50" disabled={busy || !market} onClick={onSetPrice}>
            {PRICE_DRAFT.title}
          </button>}
          <button type="button" className="text-muted hover:text-text disabled:opacity-50" disabled={busy} onClick={onAdvanced}>
            {T.advanced}
          </button>
        </div>
        </fieldset>
        {market && <ErrorBoundary key={`waiting-${market.id}`} label={WAITING_TRADES.title}>
          <WaitingTrades marketId={market.id} base={coins.base} quote={coins.quote} disabled={tradeBusy || pauseReads} onBusyChange={setStopBusy} />
        </ErrorBoundary>}
      </Card>

      {(funding || tracker.restored) && <Sheet open label={T.addFunds} onClose={fundingBusy ? undefined : closeFunding}>
        <div className="simple-funding flex flex-col gap-3 max-h-[75dvh] overflow-y-auto overscroll-contain [overflow-wrap:anywhere]">
          <h2 className="text-xl font-bold">{T.addFunds}</h2>
          <ErrorBoundary label={T.addFunds}>
            <Suspense fallback={<Spinner className="w-5 h-5" />}>
              {tracker.restored && payAsset ? <RestoredTracker mainAddress={mainAddress} assetId={payAsset.id}
                hash={tracker.restored.hash} /> : funding && <FundingForm draft={funding} mainAddress={mainAddress} onFundingBusy={setFundingBusy} onBroadcast={tracker.remember}
                afterApplied={amount && <FundedTradeCheck assetId={funding.assetId} budget={amount}
                  read={funds.refreshTradingBalance} review={reviewFundedTrade} unlock={unlockToCheck} />} />}
            </Suspense>
          </ErrorBoundary>
          <DeviceTradeHelp issue={deviceProblem} fromNode={!gate.issue && !!readProblem} onCheckFunds={checkFunds} />
          <Button variant="secondary" disabled={fundingBusy} onClick={closeFunding}>{T.back}</Button>
        </div>
      </Sheet>}
      <Sheet
        open={stage.at !== "form" && stage.at !== "funding" && !expiredReview}
        onClose={stage.at === "sending" || gate.unlockFor !== null ? undefined : () => finish(stage.at === "review")}
        label={
          stage.at === "review"
            ? reviewLines(stage.quote, side, coins).title
            : stage.at === "result"
              ? resultView(stage.result, side, coins).headline
              : side === "buy"
                ? T.buying(coins.base)
                : T.selling(coins.base)
        }
      >
        {stage.at === "review" && <Review quote={stage.quote} side={side} coins={coins} readiness={readiness}
          fundedBalance={stage.fundedScope && !deviceProblem && readiness.ready ? balanceLabel : undefined}
          deviceProblem={deviceProblem} fromNode={!gate.issue && !!readProblem} onCheckFunds={checkFunds}
          unlocking={gate.unlockFor !== null}
          onConfirm={() => confirm(stage.quote)} onBack={() => finish(true)} />}
        {stage.at === "sending" && (
          <div className="py-10 flex flex-col items-center gap-3" role="status">
            <Spinner className="w-8 h-8" />
            <span className="font-semibold">{side === "buy" ? T.buying(coins.base) : T.selling(coins.base)}</span>
          </div>
        )}
        {stage.at === "result" && <Result result={stage.result} side={side} coins={coins} onDone={() => finish(false)} onAgain={editAmount} />}
      </Sheet>

      <UnlockModal open={gate.unlockFor !== null} account={gate.pair} purpose={unlockPurpose} onClose={gate.onDismiss} onUnlocked={gate.onUnlocked} />
    </div>
  );
}

export function Review({
  quote,
  side,
  coins,
  readiness,
  onConfirm,
  onBack,
  deviceProblem, fromNode, onCheckFunds, unlocking, fundedBalance,
}: {
  quote: Extract<Quote, { kind: "ok" }>;
  side: Side;
  coins: Coins;
  readiness: OrderReadinessView;
  onConfirm: () => void;
  onBack: () => void;
  deviceProblem: DeviceProblem | null; fromNode: boolean; onCheckFunds: () => void;
  unlocking: boolean;
  fundedBalance?: string;
}) {
  const r = reviewLines(quote, side, coins);
  return (
    <div className="flex flex-col gap-4 -mx-[4px] px-[4px] max-h-[75dvh] overflow-y-auto overscroll-contain [overflow-wrap:anywhere]">
      {fundedBalance !== undefined && <p role="status" className="text-sm text-muted">
        <strong>{TERMS.readyToTrade}</strong>{" · "}<span>{fundedBalance}</span>
      </p>}
      <h2 className="text-xl font-bold">{r.title}</h2>
      <dl className="flex flex-col gap-2 text-base">
        <Row label={r.payLabel} value={r.pay} />
        <Row label={T.youGet} value={r.get} strong />
        {r.fee && <Row label={T.fee} value={r.fee} />}
      </dl>
      <OrderReadinessStatus readiness={readiness} />
      <DeviceTradeHelp issue={deviceProblem} fromNode={fromNode} onCheckFunds={onCheckFunds} />
      {/* A second click on the opener can land on either review action. Keyboard clicks have detail 0. */}
      <Button full size="lg" variant={side} onClick={event => { if (event.detail <= 1) onConfirm(); }}
        disabled={unlocking || !readiness.ready || !!deviceProblem} autoFocus>
        {actionLabel(quote, side, coins)}
      </Button>
      <p className="text-xs text-muted text-center">
        {r.cap ? `${r.cap} ` : ""}
        {T.guardLine(String(GUARD_BPS / 100))}
      </p>
      <button type="button" className="min-h-[44px] min-w-[44px] text-sm text-muted hover:text-text disabled:opacity-50" onClick={event => { if (event.detail <= 1) onBack(); }} disabled={unlocking}>
        {T.back}
      </button>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className={cn("mono text-right", strong && "font-bold")}>{value}</dd>
    </div>
  );
}

const resultLink = "inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-sm text-text underline";

function useResultScroll() {
  const viewport = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<"fits" | "more" | "end">("fits");
  useLayoutEffect(() => {
    const list = viewport.current!;
    // Done receives focus on mount. Show the outcome first, then respect
    // the reader's position even if the balance read changes the content.
    list.scrollTop = 0;
    function measure() {
      const extent = list.scrollHeight - list.clientHeight;
      // Heights are rounded but scrollTop can be fractional.
      setPosition(extent <= 1 ? "fits" : extent - list.scrollTop > 1 ? "more" : "end");
    }
    measure();
    list.addEventListener("scroll", measure);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(list);
    // The viewport can stay capped while text or the balance section grows.
    for (const child of Array.from(list.children)) observer?.observe(child);
    return () => {
      list.removeEventListener("scroll", measure);
      observer?.disconnect();
    };
  }, []);
  return { viewport, position };
}

export function Result({
  result,
  side,
  coins,
  onDone,
  onAgain,
}: {
  result: SimpleOrderResult | { error: Failure };
  side: Side;
  coins: Coins;
  onDone: () => void;
  onAgain: () => void;
}) {
  const { viewport, position } = useResultScroll();
  const v = resultView(result, side, coins);
  const refusal = "error" in result && result.error.kind === "rejected" ? result.error.reason : null;
  const deviceProblem = "error" in result ? deviceFailureProblem(result.error) : null;
  return (
    <div ref={viewport} data-overflow={position === "fits" ? undefined : ""}
      className="simple-result grid justify-items-center gap-[12px] px-[6px] pt-[4px] text-center overflow-y-auto overscroll-contain [overflow-wrap:anywhere]" role="status" aria-live="polite">
      <div
        className={cn(
          "result-mark w-[min(3.5rem,128px)] aspect-square rounded-full grid place-items-center text-2xl leading-none font-bold",
          v.tone === "good" ? "bg-success/12 text-success" : v.tone === "warn" ? "bg-attention/12 text-text" : "bg-failure/12 text-failure"
        )}
        aria-hidden
      >
        {v.tone === "good" ? "✓" : v.tone === "warn" ? "!" : "×"}
      </div>
      <p className="text-lg font-bold">{v.headline}</p>
      {v.detail && <p className="text-sm text-muted">{v.detail}</p>}
      {!("error" in result) && (result.outcome === "all" || result.outcome === "part") && <p className="text-xs text-muted">{T.confirmedLater}</p>}
      <DeviceTradeHelp issue={deviceProblem} fromNode showMessage={false} />
      {!("error" in result) && result.balanceTarget && <ResultBalances target={result.balanceTarget} />}
      {refusal === "InsufficientFunds" && (
        <Link to={WALLET.root} className={resultLink}>{TERMS.funds}</Link>
      )}
      {uncertainResult(result) ? (
        <Link to={historyLink(HISTORY_TAB.orders, { check: true })} className={resultLink}>
          {T.viewHistory}
        </Link>
      ) : refusal === "MarketDisabled" || refusal === "UnknownMarket" ? (
        <Link to={TRADE.markets} className={resultLink}>{TERMS.markets}</Link>
      ) : v.tone !== "good" && (!deviceProblem || canEditDeviceFailure(deviceProblem)) && (
        <button type="button" className="min-h-[44px] min-w-[44px] text-sm text-muted hover:text-text" onClick={onAgain}>
          {T.tryAgain}
        </button>
      )}
      <div className="result-footer sticky bottom-0 w-full bg-surface">
        {position === "more" && (
          <div data-result-more aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 flex items-center gap-[8px] text-muted">
            <span className="flex-1 border-t border-current" />
            <RiArrowDownDoubleLine className="w-[24px] h-[24px]" />
            <span className="flex-1 border-t border-current" />
          </div>
        )}
        <Button full size="lg" onClick={onDone} autoFocus>
          {T.done}
        </Button>
      </div>
    </div>
  );
}
