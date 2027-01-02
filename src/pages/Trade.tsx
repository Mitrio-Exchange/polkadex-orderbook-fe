import { ADVANCED_TERMS } from "@/copy/advancedTerms";
import { WAITING_TRADES } from "@/copy/waitingTrades";
import { balanceText } from "@/lib/wallet/exactCapacity";
import { displayHistoryDecimal, historyPrice, remainingAmount, tradeSide } from "@/lib/trading/orderDetails";
import { SIMPLE_TRADE } from "@/copy/simpleTrade";
import { SHELL } from "@/copy/shell";
import { TERMINAL } from "@/copy/terminal";
import { LastPrice } from "@/components/trading/LastPrice";
import { AllMarketsCancel } from "@/components/trading/AllMarketsCancel";
import { HISTORY } from "@/copy/history";
import { Fragment, lazy, Suspense, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { useParams, useNavigate, useLocation, Link } from "react-router-dom";
import { useMarkets, useBookLevels, useDepthBook, useRecentTrades, useOpenOrders } from "@orderbook/core/hooks";
import { useCreateOrder } from "@orderbook/core/hooks";
import { useOrderReadiness } from "@orderbook/core/hooks/useOrderReadiness";
import { OrderReadinessStatus } from "@/components/trading/OrderReadinessStatus";
import { getCurrentMarket } from "@orderbook/core/helpers";
import { defaultConfig } from "@orderbook/core/config";
import { useSettingsProvider } from "@orderbook/core/providers/public/settings";
import { useProfile } from "@orderbook/core/providers/user/profile";

import { Card, Segmented, Button, Input, Tabs, Spinner, cn } from "@/ui";
import { numberText } from "@orderbook/core/utils/orderbookService/venue/units";
import { ListState } from "@/components/common/ListState";
import { resolveListState } from "@/lib/lists/listState";
import { CancelOrderButton } from "@/components/trading/CancelOrderButton";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import { marketReadiness, marketUnavailableMessage } from "@/lib/trading/marketState";
import { marketId, marketLabel } from "@/lib/trading/marketRef";
import { dayFiguresState, isAbsent, tickerChange, tickerNumber, tradeToneClass, UNKNOWN_FIGURE } from "@/lib/trading/tickerDisplay";
import { DAY_FIGURES } from "@/copy/dayFigures";
import type { DayFiguresState } from "@/lib/trading/tickerDisplay";
import { TRADE, WALLET } from "@/lib/routes/wallet";
import { marketOptions, type MarketOptions } from "@/lib/trading/marketOptions";
import { orderStatusText } from "@/lib/trading/orderStatus";
import { MARKET_SWITCH } from "@/copy/marketSwitch";
import { canSubmitAmount, describeAmountProblem, describePriceProblem } from "@/lib/amount/amountInput";
import { OrderSizingControls } from "@/components/trading/OrderSizingControls";
import { bestLevels, groupLevels, type DisplayLevel } from "@/lib/trade/advancedSizing";
import { MarketFinder } from "@/components/trading/MarketFinder";
import { useSigningGate } from "@/lib/account/useSigningGate";
import { UnlockModal } from "@/components/account/UnlockModal";
import { useIsConnected } from "@/lib/account/useIsConnected";
import { CancelAllOrdersButton } from "@/components/trading/CancelAllOrdersButton";
import { fillIntent, type BookRow, type OrderType } from "@/lib/trading/clickToFill";
import { OrderbookSide } from "@/components/trading/OrderbookSide";
import { OrderOptions } from "@/components/trading/OrderOptions";
import { captureOrder, reviewMatches, reviewMarketKey, REVIEW_MAX_AGE_MS, type AdvancedReview } from "@/lib/trade/advancedReview";
import { skipAdvancedReview, useSkipAdvancedReview } from "@/lib/trade/orderReviewPreference";
import { AdvancedOrderReview } from "@/components/trading/AdvancedOrderReview";
import { DEFAULT_OPTIONS, settleOptions } from "@/lib/trade/orderOptions";
import { ORDER_OPTIONS } from "@/copy/orderOptions";
import { failureOf } from "@orderbook/core/utils/orderbookService/venue/service";
import type { Market } from "@orderbook/core/utils/orderbookService";
import { PriceChart } from "@/components/trading/PriceChart";
import { WalletDraftFile } from "@/features/simpleTrade/WalletDraftFile";
import { venueConfig } from "@/config/venue";
import { SimpleTrade } from "@/features/simpleTrade/SimpleTrade";
import { SetPriceTrade } from "@/features/simpleTrade/SetPriceTrade";
import { PRICE_DRAFT } from "@/copy/priceDraft";
import { OrderRecovery } from "@/components/trading/OrderRecovery";
import { ORDER_RECOVERY } from "@/copy/orderRecovery";
import { TRADE_VIEW } from "@/copy/tradeView";
import { TERMS } from "@/copy/terms";
import { FUNDS } from "@/copy/funds";
import { loadTradeView, saveTradeView, type TradeView } from "@/lib/trade/viewPreference";
import type { SimpleDraft, AdvancedDraft } from "@/lib/trade/draft";

const OrderHistory = lazy(() => import("@/pages/History").then(m => ({ default: m.OrderHistory })));
const TradeHistory = lazy(() => import("@/pages/History").then(m => ({ default: m.TradeHistory })));
const WalletOverview = lazy(() => import("@/pages/Wallet").then(m => ({ default: m.WalletOverview })));

export function Trade() {
  const { id = defaultConfig.landingPageMarket } = useParams();
  const { search } = useLocation();
  const { list, loading: marketsLoading, isError: marketsFailed, retryMarkets, tickersRead } = useMarkets();
  const market = useMemo(() => getCurrentMarket(list, id), [list, id]);
  const { selectedAddresses: { mainAddress, tradeAddress } } = useProfile();
  // A buy entry starts a blank Simple form. This is only a mount-time hint:
  // later URL changes must not replace drafts, reviews or held actions, and
  // entering from /swap must not overwrite the user's saved Pro preference.
  const [preference, setPreference] = useState(() =>
    new URLSearchParams(search).get("view") === "simple"
      ? { view: "simple" as TradeView, failed: false }
      : loadTradeView());
  const setMode = (view: TradeView) => setPreference({ view, failed: !saveTradeView(view) });
  const [context, setContext] = useState({ id, mainAddress, tradeAddress, version: 0 });
  let current = context;
  if (id !== context.id || mainAddress !== context.mainAddress || tradeAddress !== context.tradeAddress) {
    // Connecting for the first time must preserve input. Replacing or clearing
    // a previously selected wallet/key must discard its drafts and held actions.
    const reset = id !== context.id ||
      (!!context.mainAddress && mainAddress !== context.mainAddress) ||
      (!!context.tradeAddress && tradeAddress !== context.tradeAddress);
    current = { id, mainAddress, tradeAddress, version: context.version + Number(reset) };
    setContext(current);
  }
  // The keyed workspace remounts on navigation. Restore focus only for a market choice.
  const selector = useRef<HTMLSelectElement>(null);
  const chosen = useRef<string | null>(null);
  const navigate = useNavigate();
  const chooseMarket = (next: string) => {
    if (next === (market?.id ?? id)) {
      selector.current?.focus();
      return;
    }
    chosen.current = next;
    navigate(TRADE.trading(next));
  };
  useLayoutEffect(() => {
    if (chosen.current === id) selector.current?.focus();
    chosen.current = null;
  }, [id]);

  // Reset drafts, reviews and held actions as one unit when their context changes.
  // Only the preferred view survives, so a storage failure cannot reset it mid-visit.
  return <TradeWorkspace key={current.version} retryMarkets={marketsFailed ? retryMarkets : undefined} selector={selector} chooseMarket={chooseMarket}
    market={market} id={id} marketsLoading={marketsLoading} marketsFailed={!!marketsFailed} mode={preference.view}
    switcher={marketOptions({ list, current: market, id, loading: marketsLoading, failed: !!marketsFailed })}
    setMode={setMode} preferenceFailed={preference.failed} day={dayFiguresState({ markets: list, tickersRead: tickersRead ?? 0 })} />;
}

type MarketChoice = {
  retryMarkets?: () => Promise<void>;
  selector: React.RefObject<HTMLSelectElement>;
  chooseMarket: (next: string) => void;
};

function TradeWorkspace({ retryMarkets, selector, chooseMarket, market, id, marketsLoading, marketsFailed, mode, setMode, preferenceFailed, switcher, day }: MarketChoice & {
  market: ReturnType<typeof getCurrentMarket>; id: string; marketsLoading: boolean; marketsFailed: boolean; switcher: MarketOptions; day: DayFiguresState;
  mode: TradeView; setMode: (view: TradeView) => void; preferenceFailed: boolean;
}) {
  const [simple, setSimple] = useState<SimpleDraft>({ side: "buy", typed: "" });
  const [side, setSide] = useState<Side>("Bid");
  const [drafts, setDrafts] = useState<Drafts>({});
  const editDraft = (side: Side, update: SetStateAction<AdvancedDraft>) => setDrafts(previous => ({
    ...previous, [side]: typeof update === "function" ? update(previous[side] ?? emptyDraft(side)) : update,
  }));
  const chooseSide = (next: Side, carry: boolean) => {
    if (next === side) return;
    if (carry) setDrafts(previous => ({ ...previous,
      [next]: previous[next] ?? { ...(previous[side] ?? emptyDraft(side)), side: next },
    }));
    setSide(next);
  };
  const guidance = useRef<HTMLParagraphElement>(null);
  const [formBusy, setBusy] = useState(false);
  const [handoff, setHandoff] = useState<SimpleDraft | null>(null);
  const [focusAmount, setFocusAmount] = useState(false);
  const busy = formBusy || !!handoff;
  const switchView = (view: TradeView) => { if (!busy && view !== mode) { setFocusAmount(false); setMode(view); } };
  /*
    Decided once, for BOTH modes. Until 2026-10-02 the market lookup never said
    "not found" (it fell back to the first market), so an unknown id never
    reached Pro's own check. Now that it does, Simple - the default - must not
    render an empty form whose Buy button silently does nothing.
  */
  const unknown = marketReadiness(market, id, marketsLoading).state === "unknown";

  return (
    <div className="flex-1 flex flex-col min-w-0 [overflow-wrap:anywhere]">
      {/* The market selector is the visible title. Only the name of a market that was found is said. */}
      <h1 className="sr-only">{MARKET_SWITCH.heading(unknown ? undefined : market?.name)}</h1>
      <MarketBar retryMarkets={retryMarkets} loading={marketsLoading} selector={selector} chooseMarket={chooseMarket} market={market} day={day} switcher={switcher} mode={mode} setMode={switchView} busy={busy} />
      <div className="trade-actions px-[16px] py-2 text-xs text-muted">
        <p ref={guidance} tabIndex={-1}>{busy ? TRADE_VIEW.busy : TRADE_VIEW.drafts}</p>
        {preferenceFailed && <p role="status">{TRADE_VIEW.failed}</p>}
        {mode === "simple" && !busy && market && venueConfig.ok && (
          <WalletDraftFile venue={venueConfig.config} market={market} draft={simple} onApply={setSimple} />
        )}
      </div>
      <ErrorBoundary label={ORDER_RECOVERY.title}><OrderRecovery onEmpty={() => (busy ? guidance : selector).current?.focus()} /></ErrorBoundary>
      {unknown ? (
        <MarketUnavailable id={id} failed={marketsFailed} />
      ) : (
        <>
          {/*
            The Pro subtree assumes a RESOLVED market - its order form reads
            market.baseAsset.id unguarded, where Simple guards every access. That
            asymmetry produced a black page: mounting Pro before the market list
            arrived threw, and an uncaught render error unmounts the whole tree.
            ProGate answers the question once, before anything that depends on it.
          */}
          {mode === "simple" ? (
            <fieldset disabled={!!handoff} className="trade-actions contents">
              <SimpleTrade market={market} onAdvanced={() => switchView("pro")} draft={simple} setDraft={setSimple} onBusyChange={setBusy} pauseReads={!!handoff}
                onSetPrice={() => { if (!busy) setHandoff({ ...simple }); }} />
            </fieldset>
          ) : (
            <ProGate market={market} id={id} isLoading={marketsLoading} drafts={drafts} side={side} editDraft={editDraft} chooseSide={chooseSide} onBusyChange={setBusy} focusAmount={focusAmount} />
          )}
        </>
      )}
      {handoff && <ErrorBoundary label={PRICE_DRAFT.title} onReset={() => setHandoff(null)}>
        <SetPriceTrade market={market} source={handoff} replaces={hasDraftToReplace(drafts[handoff.side === "buy" ? "Bid" : "Ask"])}
          onDone={() => { setHandoff(null); setSimple(current => ({ ...current, typed: "" })); }}
          onClose={() => setHandoff(null)} onApply={draft => {
            editDraft(draft.side, draft); setSide(draft.side); setHandoff(null); setFocusAmount(true); setMode("pro");
          }} />
      </ErrorBoundary>}
    </div>
  );
}

/** A link to a market that does not exist: say so, and offer the way out. */
function MarketUnavailable({ id, failed }: { id: string; failed: boolean }) {
  return (
    <div className="flex-1 px-6 py-20 text-center">
      <p role="alert" className="text-sm text-failure">
        {failed ? MARKET_SWITCH.lookupFailed : marketUnavailableMessage(id)}
      </p>
      <Link to={TRADE.markets} className="inline-flex items-center min-h-[44px] mt-4 text-sm text-text underline trade-focus">
        {MARKET_SWITCH.browse}
      </Link>
    </div>
  );
}

/** Full pro terminal: chart, open orders, order book, and the limit/market order form. */
function ProGate({
  market,
  id,
  isLoading,
  ...form
}: {
  market: any;
  id: string;
  isLoading: boolean;
} & TerminalProps) {
  const readiness = marketReadiness(market, id, isLoading);

  if (readiness.state === "loading") {
    return (
      <div className="flex-1 flex justify-center py-20">
        <Spinner />
      </div>
    );
  }

  if (readiness.state === "unknown") {
    return (
      <div role="alert" className="flex-1 px-6 py-20 text-center text-sm text-failure">
        {marketUnavailableMessage(readiness.id)}
      </div>
    );
  }

  // The boundary is belt AND braces. The gate stops the failure we diagnosed;
  // the boundary stops the NEXT one from blanking the app, which is the part
  // that made this bug expensive to report.
  return (
    <ErrorBoundary label={TERMS.advancedView}>
      <ProTerminal market={market} id={id} {...form} />
    </ErrorBoundary>
  );
}

type Side = AdvancedDraft["side"];
const sideTone = (side: unknown) => side === "Bid" ? "text-up" : side === "Ask" ? "text-down" : "text-muted";
type Drafts = Partial<Record<Side, AdvancedDraft>>;
const emptyDraft = (side: Side): AdvancedDraft => ({ side, price: "", amount: "", type: "LIMIT" });

function hasDraftToReplace(draft?: AdvancedDraft): boolean {
  if (!draft) return false;
  const options = settleOptions(draft);
  return Boolean(draft.amount.trim() || draft.price.trim()) || draft.type === "MARKET" ||
    options.tif !== DEFAULT_OPTIONS.tif || options.postOnly || options.expiry !== DEFAULT_OPTIONS.expiry;
}

type TerminalProps = { drafts: Drafts; side: Side; editDraft: (side: Side, update: SetStateAction<AdvancedDraft>) => void;
  chooseSide: (side: Side, carry: boolean) => void; onBusyChange: (busy: boolean) => void; focusAmount?: boolean };
type AdvancedFormProps = { draft: AdvancedDraft; setDraft: Dispatch<SetStateAction<AdvancedDraft>>;
  selectSide: (side: Side) => void; wide: boolean; onBusyChange: (busy: boolean) => void; focusAmount?: boolean };

function ProTerminal({ market, id, drafts, side, editDraft, chooseSide, onBusyChange, focusAmount }: { market: Market; id: string } & TerminalProps) {
  const connected = useIsConnected();
  const skipReview = useSkipAdvancedReview();
  const [wide, setWide] = useState(() => window.matchMedia?.("(min-width: 1280px)").matches ?? false);
  useEffect(() => {
    const media = window.matchMedia?.("(min-width: 1280px)");
    if (!media) return;
    const resize = () => setWide(media.matches);
    media.addEventListener("change", resize);
    return () => media.removeEventListener("change", resize);
  }, []);
  const [busySide, setBusySide] = useState<Side | null>(null);
  const busy = busySide !== null;
  useEffect(() => { onBusyChange(busy); return () => onBusyChange(false); }, [busy, onBusyChange]);
  const book = useBookLevels(market.id);
  const root = useRef<HTMLDivElement>(null);
  const draft = drafts[side] ?? emptyDraft(side);
  // Changing side remounts the keyed form. Only explicit side controls should reclaim focus.
  const focusSide = useRef(false);
  useLayoutEffect(() => {
    if (!focusSide.current) return;
    focusSide.current = false;
    root.current?.querySelector<HTMLButtonElement>(".advanced-side button[aria-pressed=true]")?.focus();
  }, [side]);

  useEffect(() => {
    const shortcuts = (event: KeyboardEvent) => {
      const panel = root.current;
      if (!panel || busy || event.defaultPrevented || event.repeat || event.isComposing ||
          event.metaKey || event.altKey || event.ctrlKey || document.querySelector('[role="dialog"],dialog[open]')) return;
      const target = event.target instanceof Element ? event.target : null;
      const row = target?.closest<HTMLButtonElement>("button[data-book-price]");
      if (row && panel.contains(row) && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
        const rows = Array.from(panel.querySelectorAll<HTMLButtonElement>("button[data-book-price]"));
        const next = rows.indexOf(row) + (event.key === "ArrowUp" ? -1 : 1);
        event.preventDefault();
        rows[Math.max(0, Math.min(next, rows.length - 1))]?.focus();
        return;
      }
      const control = 'input,textarea,select,button,a[href],summary,[tabindex],[role="switch"],[role="checkbox"],[role="radio"],[contenteditable]:not([contenteditable="false"]),[role="button"],[role="tab"],[role="combobox"],[role="textbox"],[role="slider"],[role="menuitem"]';
      if (target?.closest(control) || document.activeElement?.closest(control)) return;
      switch (event.key.toLowerCase()) {
        case "b": chooseSide("Bid", !wide); break;
        case "s": chooseSide("Ask", !wide); break;
        case "escape": editDraft(side, emptyDraft(side)); break;
        case "enter": panel.querySelector<HTMLButtonElement>(`[data-side="${side}"] button[data-advanced-submit]`)?.click(); break;
        case "arrowdown": panel.querySelector<HTMLButtonElement>('button[data-book-price="up"]')?.focus(); break;
        case "arrowup": {
          const asks = panel.querySelectorAll<HTMLButtonElement>('button[data-book-price="down"]');
          asks[asks.length - 1]?.focus(); break;
        }
        default: return;
      }
      event.preventDefault();
    };
    document.addEventListener("keydown", shortcuts);
    return () => document.removeEventListener("keydown", shortcuts);
  }, [side, wide, busy, chooseSide, editDraft]);
  /*
    Announced to assistive technology only.

    A sighted user SEES the type tab move to Limit and the price field appear,
    which is what makes changing it on their behalf acceptable at all. A screen
    reader user sees none of that, so the same change has to be spoken. Empty
    unless a click actually changed something (`switchedType`), because a live
    region that fires on every click becomes noise and gets tuned out.
  */
  const [announcedDraft, setAnnouncedDraft] = useState<AdvancedDraft | null>(null);
  // A side switch, edit or review ends the notice, even if the user later returns.
  useEffect(() => {
    if (announcedDraft && (busy || announcedDraft !== draft)) setAnnouncedDraft(null);
  }, [announcedDraft, busy, draft]);

  const pickPrice = (row: BookRow) => {
    if (busy) return;
    const intent = fillIntent(row, draft.type);
    // Null means the row has no usable price. Doing nothing is deliberate:
    // filling "0" would put a real number in a price field, and filling ""
    // would wipe a price the user had already typed. See clickToFill.ts.
    if (!intent) return;
    const next = { ...draft, price: intent.price, type: intent.type };
    editDraft(side, next);
    setAnnouncedDraft(intent.switchedType ? next : null);
  };

  return (
    <div ref={root} className="min-w-0 flex-1 grid gap-2 xl:gap-x-[min(0.5rem,16px)] p-2 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px_300px] xl:grid-cols-[minmax(0,1fr)_minmax(256px,0.6fr)_minmax(480px,1.4fr)]">
      <div className="flex flex-col gap-2 min-w-0">
        <Chart market={market} />
        <OrdersPanel market={market} />
      </div>
      <OrderbookPanel
        market={market}
        id={id}
        book={book}
        onPickPrice={pickPrice}
      />
      <div className="min-w-0">
        <div className="grid gap-2 xl:grid-cols-2 items-start">
          {(wide ? ["Bid", "Ask"] as const : [busySide ?? side]).map(formSide => (
            <fieldset key={formSide} data-side={formSide} aria-label={formSide === "Bid" ? TERMINAL.buyForm : TERMINAL.sellForm}
              className={cn("min-w-0 rounded-xl", wide && side === formSide && "trade-active")} disabled={busy && busySide !== formSide}
              onFocusCapture={() => { if (wide && !busy) chooseSide(formSide, false); }}>
              <PlaceOrder book={book} market={market} id={id} draft={drafts[formSide] ?? emptyDraft(formSide)}
                setDraft={update => editDraft(formSide, update)} wide={wide}
                selectSide={next => {
                  focusSide.current = next !== side;
                  chooseSide(next, true);
                }}
                onBusyChange={value => setBusySide(current => value ? formSide : current === formSide ? null : current)}
                focusAmount={focusAmount && side === formSide} />
              {wide && side === formSide && <p className="px-2 text-xs text-muted">{TERMINAL.active}</p>}
            </fieldset>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">
          {TERMINAL.shortcuts} {connected && (skipReview ? TERMINAL.sendShortcut : TERMINAL.reviewShortcut)} {TERMINAL.priceShortcut}
        </p>
      </div>
      <span aria-live="polite" className="sr-only">
        {announcedDraft && TERMINAL.switchedToLimit(
          announcedDraft.side === "Bid" ? TERMINAL.buyForm : TERMINAL.sellForm,
          announcedDraft.price, market.quoteAsset.ticker,
        )}
      </span>
    </div>
  );
}

function MarketBar({
  retryMarkets,
  loading,
  selector,
  chooseMarket,
  market,
  day,
  switcher,
  mode,
  setMode,
  busy,
}: MarketChoice & {
  loading: boolean;
  market: any;
  /** The 24-hour cells when shown, one sentence when the venue has none, nothing while unknown (#52). */
  day: DayFiguresState;
  switcher: MarketOptions;
  mode: "simple" | "pro";
  setMode: (m: "simple" | "pro") => void;
  busy: boolean;
}) {
  const { onUserFavoriteMarketPush } = useProfile();
  const change = tickerChange(market?.price_change_percent_num);
  const retry = useRef<HTMLButtonElement>(null);
  const [requested, setRequested] = useState(false);
  // A cached list can still offer choices while a newer read is unavailable.
  const note = switcher.note ?? (retryMarkets ? MARKET_SWITCH.failed : requested && loading ? MARKET_SWITCH.loading : null);
  // Keep the same focused button through loading and another failure. On
  // success, hand focus to the list only if the user stayed on that button.
  useLayoutEffect(() => {
    if (!requested || retryMarkets || loading) return;
    if (retry.current === document.activeElement) selector.current?.focus();
    setRequested(false);
  }, [requested, retryMarkets, loading, selector]);
  return (
    // Wraps on a narrow screen or at large text: a strip that scrolled sideways without a scrollbar
    // put the view toggle out of reach on a phone. At desktop width it stays one 64px row.
    <div className="trade-actions flex flex-wrap items-center gap-x-3 sm:gap-x-6 gap-y-2 px-[16px] py-2 min-h-16 border-b border-border">
      {/*
        Every market the venue lists, from the same hook as the Markets page
        (review 2026-11-18, 3.1 C4). It had one option and could not switch.
        When the list is not there, the current market stays and the note says
        why. Disabled while a trade step is open, like the view toggle, because
        leaving the market resets its drafts.
      */}
      <div className="relative flex flex-col min-w-0">
        <div className="flex flex-wrap items-center gap-1">
        <select
          ref={selector}
          aria-label={MARKET_SWITCH.label}
          value={switcher.value}
          disabled={busy}
          onChange={(e) => chooseMarket(e.target.value)}
          className="min-h-[44px] min-w-[44px] max-w-full bg-transparent text-lg font-bold trade-focus cursor-pointer disabled:opacity-50"
        >
          {switcher.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        {!busy && market && <MarketFinder switcher={switcher} choose={chooseMarket} toggle={onUserFavoriteMarketPush} />}
        </div>
        {note && <span role="status" className="text-xs text-muted">{note}</span>}
        {(retryMarkets || requested) && (
          <button type="button" ref={retry} aria-disabled={!retryMarkets || loading}
            className="min-h-[44px] self-start text-sm font-semibold underline underline-offset-4 aria-disabled:no-underline aria-disabled:text-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-current"
            onClick={() => {
              if (!retryMarkets || loading) return;
              setRequested(true);
              void retryMarkets();
            }}>
            {MARKET_SWITCH.retry}
          </button>
        )}
      </div>
      <div className={day === "none" ? "flex min-w-0 max-w-full flex-wrap items-center gap-x-3 gap-y-[4px] sm:gap-x-6" : "contents"}>
        <Stat label={DAY_FIGURES.last} value={<LastPrice price={tickerNumber(market?.last)} />} />
        {day === "shown" && <>
          <Stat
            label={DAY_FIGURES.change}
            value={change.text}
            // "unknown" and "flat" both fall through to the neutral tone. The old
            // expression was `>= 0 ? "up" : "down"`, and `undefined >= 0` is false,
            // so a market with no ticker data was painted as a loss.
            tone={change.tone === "up" ? "up" : change.tone === "down" ? "down" : undefined}
          />
          <Stat label={DAY_FIGURES.volume24h} value={tickerNumber(market?.volume, 0)} />
        </>}
        {day === "none" && (
          <span className="flex-[1_1_12ch] max-w-48 text-xs text-muted">{DAY_FIGURES.notYet}</span>
        )}
      </div>
      <fieldset disabled={busy} aria-label={TRADE_VIEW.title} className="ml-auto min-w-0 max-w-full disabled:opacity-50">
        <Segmented
          className="flex-wrap [&>button]:min-h-[44px] [&>button]:basis-auto [&>button]:px-[12px] [&>button]:py-[10px] [&>button]:text-[0.8125rem]
            [&>button:focus-visible]:[outline:2px_solid_currentColor] [&>button:focus-visible]:-outline-offset-4"
          value={mode}
          onChange={(v) => setMode(v as "simple" | "pro")}
          items={[
            // The code keeps "pro"; the user sees docs/UX.md's word (2.2 stuck point 11).
            { value: "simple", label: TERMS.simple },
            { value: "pro", label: TERMS.advanced },
          ]}
        />
      </fieldset>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: "up" | "down" }) {
  return (
    <div className="flex flex-col min-w-0 max-w-full [overflow-wrap:anywhere]">
      <span className="text-xs text-muted">{label}</span>
      <span className={cn("text-sm font-semibold mono", tone === "up" && "text-up", tone === "down" && "text-down")}>
        {value}
      </span>
    </div>
  );
}

function Chart({ market }: { market: any }) {
  /*
    `market.name` is built from the engine tickers ("PDEX/USDT"), which is
    what the price feed resolves. Not `market.id` (the feed 404s on asset ids)
    and not a display pair (AKSUM where the feed only knows PDEX).
  */
  return <PriceChart marketName={market?.name} />;
}

// Use market precision as a minimum so an actual fill retains every digit.
// Only older trades lack the gateway's exact decimal.
function recentTradeFigure(exact: string | null | undefined, legacy: unknown, places?: number) {
  const value = exact !== undefined ? balanceText(exact)
    : typeof legacy === "number" ? numberText(legacy)
    : typeof legacy === "string" ? balanceText(legacy.trim()) : null;
  return tradeFigure(value, places);
}

function tradeFigure(value: string | null, places?: number) {
  const shown = displayHistoryDecimal(value, places);
  // One group and its separator fit even in the narrow layout.
  if (shown.length <= 4) return shown;
  // Leave separators with the digits before them. Inline break opportunities
  // preserve selection and the accessible name without inserting spaces.
  const parts = shown.match(/\d{1,3}[,.]?/g);
  if (!parts || parts.join("") !== shown) return shown;
  return parts.map((part, i) => (
    <Fragment key={i}>{i > 0 && <wbr style={{ display: "inline" }} />}{part}</Fragment>
  ));
}

function recentTradeColumn(label: string, ticker?: string | null) {
  const unit = TERMINAL.tradeUnit(ticker);
  // Move the unit as a whole before breaking a wide symbol inside its parentheses.
  return unit ? <>{label} <span className="inline-block max-w-full break-all">{unit}</span></> : label;
}

function OrderbookPanel({
  market,
  id,
  onPickPrice,
  book,
}: {
  market: any;
  id: string;
  book: ReturnType<typeof useBookLevels>;
  onPickPrice: (row: BookRow) => void;
}) {
  const { list: trades, loading, isError, isFetching, isPaused, refetch } = useRecentTrades(market?.id || id);
  const tradesHeading = useId();
  const tradesWarning = useId();
  const tradesTitle = useRef<HTMLHeadingElement>(null);
  const tradeColumns = useRef<HTMLDivElement>(null);
  const hasTrades = trades.length > 0;
  const [pinColumns, setPinColumns] = useState(false);
  useLayoutEffect(() => {
    const row = tradeColumns.current;
    if (!row || typeof ResizeObserver === "undefined") return;
    const table = row.parentElement!;
    // A wrapped unit can occupy almost the whole table. Let the headings
    // scroll with the trades unless at least half remains for the figures.
    const measure = () => setPinColumns(row.offsetHeight * 2 <= table.clientHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(table);
    observer.observe(row);
    return () => observer.disconnect();
  }, [hasTrades]);
  const grouping = useRef<HTMLSelectElement>(null);
  const [multiple, setMultiple] = useState<1 | 10 | 100>(1);
  const asks = bestLevels(book?.asks ?? [], "Ask").slice(0, 12).reverse();
  const bids = bestLevels(book?.bids ?? [], "Bid").slice(0, 12);

  return (
    <Card className="flex flex-col overflow-hidden">
      <div data-book-heading className="px-[min(0.75rem,24px)] py-2 text-xs font-semibold text-muted border-b border-border flex flex-wrap items-center justify-between gap-1">
        <span>{ADVANCED_TERMS.book}</span>
        <select
          className={cn(
            "min-h-[44px] min-w-[44px] max-w-full scroll-my-1 rounded-md border border-muted bg-surface-2 px-[min(0.5rem,16px)] text-text",
            "[color-scheme:dark] [[data-theme=light]_&]:[color-scheme:light]",
            "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
          )}
          ref={grouping}
          aria-label={TERMINAL.grouping}
          value={multiple}
          onChange={event => setMultiple(Number(event.target.value) as 1 | 10 | 100)}
        >
          {[1, 10, 100].map(n => <option key={n} value={n} className="bg-surface-2 text-text">{n}x</option>)}
        </select>
        <span>{market?.quoteAsset?.ticker}</span>
      </div>
      <div className="flex justify-between gap-[4px] px-[12px] py-[4px] text-xs text-muted">
        <span>{HISTORY.tradePrice}</span>
        <span className="text-right">{TERMINAL.size}</span>
      </div>
      {multiple === 1 ? <BookRows market={market} asks={asks} bids={bids} pick={onPickPrice} /> :
        <GroupedBook key={multiple} selector={grouping} market={market} multiple={multiple} pick={onPickPrice} />}
      <section data-recent-trades aria-labelledby={tradesHeading} className="border-t border-border">
        {/* The notice starts 16px below the viewport edge. Leave another
            4px beyond its reserved space when navigating to the heading. */}
        <h2 id={tradesHeading} ref={tradesTitle} tabIndex={-1} className="recent-trade-copy trade-focus-inset py-[min(0.5rem,12px)] text-xs font-semibold text-muted">{TERMINAL.recentTrades}</h2>
        {isPaused ? (
          <p id={tradesWarning} role="status" className="recent-trade-copy pb-2 text-sm">{trades.length ? TERMINAL.tradesPausedCached : TERMINAL.tradesPaused}</p>
        ) : isError ? (
          <div className="recent-trade-copy pb-2 text-sm">
            <p id={tradesWarning} role="alert">{trades.length ? TERMINAL.tradesStale : TERMINAL.tradesFailed}</p>
            <Button variant="secondary" className="trade-focus-inset mt-2 min-h-[44px] max-w-full" disabled={isFetching}
              onClick={() => {
                // The retry can disappear immediately. Keep Enter away from the order shortcut.
                // Native focus can leave a partly visible heading under the sticky header.
                tradesTitle.current?.focus({ preventScroll: true });
                tradesTitle.current?.scrollIntoView?.({ block: "center" });
                void refetch();
              }}>
              {isFetching ? TERMINAL.checkingTrades : TERMINAL.checkTrades}
            </Button>
          </div>
        ) : !trades.length && (
          <p role="status" className="recent-trade-copy pb-2 text-sm">{loading || isFetching ? TERMINAL.tradesLoading : TERMINAL.tradesEmpty}</p>
        )}
        {hasTrades && (
          <div role="table" aria-labelledby={tradesHeading} tabIndex={0}
            aria-describedby={isPaused || isError ? tradesWarning : undefined}
            className="border-2 border-transparent overflow-y-auto text-xs [overflow-wrap:anywhere] trade-focus-inset">
            <div ref={tradeColumns} role="row" className={cn("grid grid-cols-2 gap-2 px-[calc(0.75rem-2px)] py-1 bg-surface text-muted",
              pinColumns && "sticky top-0")}>
              <span role="columnheader">{recentTradeColumn(HISTORY.tradePrice, market?.quoteAsset?.ticker)}</span>
              <span role="columnheader" className="text-right">{recentTradeColumn(TERMINAL.size, market?.baseAsset?.ticker)}</span>
            </div>
            {trades.slice(0, 20).map((t: any, i: number) => (
              <div key={i} role="row" className="grid grid-cols-2 gap-2 px-[calc(0.75rem-2px)] py-1">
                {/* No price_change is unknown, not a rise: neutral, like the ticker (3.4 U3). */}
                <span role="cell" className={cn("mono", tradeToneClass(t.price_change))}>
                  {recentTradeFigure(t.priceText, t.price ?? t[0], market?.quotePrecision)}
                </span>
                <span role="cell" className="text-right mono text-muted">
                  {recentTradeFigure(t.qtyText, t.qty ?? t.amount ?? t[1], market?.basePrecision)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </Card>
  );
}

function GroupedBook({ market, multiple, pick, selector }: {
  market: Market;
  multiple: 10 | 100;
  pick: (row: BookRow) => void;
  selector: React.RefObject<HTMLSelectElement>;
}) {
  const deep = useDepthBook(market.id, multiple);
  const focused = useRef<HTMLElement | null>(null);
  const hint = useId();
  const offeredRetry = useRef(false);
  const asks = deep.data && groupLevels(market, deep.data.asks, "Ask", multiple);
  const bids = deep.data && groupLevels(market, deep.data.bids, "Bid", multiple);
  const unavailable = deep.isError || !asks || !bids;
  const loading = deep.isPending || (unavailable && deep.isFetching);

  // Keep the retry button mounted during a refresh. If it or a focused
  // price disappears, leave Enter on a control, away from order shortcuts.
  useLayoutEffect(() => {
    if (!loading) offeredRetry.current = unavailable;
    if (focused.current && !focused.current.isConnected) {
      focused.current = null;
      if (document.activeElement === document.body) selector.current?.focus();
    }
  });

  return (
    <div
      onFocusCapture={event => { focused.current = event.target; }}
      onBlurCapture={event => {
        // Some browsers also blur during removal. Let the layout effect
        // handle that first, then forget a control the user left voluntarily.
        const target = event.target;
        queueMicrotask(() => {
          if (focused.current === target && document.activeElement !== target) focused.current = null;
        });
      }}
    >
      {loading || unavailable ? (
        <div data-book-recovery className="max-lg:mb-[var(--book-notice-space,0px)] py-[12px] text-sm [overflow-wrap:anywhere]">
          {loading ? <p role="status">{TERMINAL.deepLoading}</p> : <p role="alert">{TERMINAL.deepError}</p>}
          <p className="mt-1 text-muted" id={hint}>{TERMINAL.deepHint}</p>
          {(!loading || offeredRetry.current) && (
            <button
              type="button"
              aria-describedby={hint}
              aria-disabled={loading}
              className="mt-1 min-h-[44px] min-w-[44px] max-w-full scroll-my-1 max-md:scroll-mb-[calc(40dvh+4px)] font-semibold underline underline-offset-4 aria-disabled:text-muted aria-disabled:no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-current"
              onClick={() => { if (!loading) void deep.refetch({ cancelRefetch: false }); }}
            >
              {SHELL.tryAgain}
            </button>
          )}
        </div>
      ) : !asks.length && !bids.length ? (
        <p className="px-3 py-3 text-sm text-muted" role="status">{TERMINAL.deepEmpty}</p>
      ) : (
        <BookRows grouped market={market} asks={asks.slice(0, 12).reverse()} bids={bids.slice(0, 12)} pick={pick} />
      )}
    </div>
  );
}

function BookRows({ market, asks, bids, pick, grouped }: {
  market: Market & { last?: string | number | null };
  asks: DisplayLevel[];
  bids: DisplayLevel[];
  pick: (row: BookRow) => void;
  grouped?: boolean;
}) {
  // A single tick may be too fine for the market's display precision
  // even when the grouped prices can be shown and selected exactly.
  const places = (row: DisplayLevel) => Array.isArray(row) ? row[0].split(".")[1]?.length ?? 0 : 0;
  const pricePlaces = grouped
    ? Math.max(market.quotePrecision ?? 0, ...asks.map(places), ...bids.map(places))
    : market.quotePrecision;
  const props = { onPick: pick, quoteTicker: market.quoteAsset.ticker, pricePlaces, sizePlaces: market.basePrecision };
  return <>
    <OrderbookSide rows={asks} tone="down" {...props} />
    <div className="px-3 py-2 text-center font-bold mono border-y border-border [overflow-wrap:anywhere]">{tickerNumber(market.last)}</div>
    <OrderbookSide rows={bids} tone="up" {...props} />
  </>;
}

function PlaceOrder({
  book,
  market,
  id,
  draft,
  setDraft,
  onBusyChange,
  focusAmount,
  wide,
  selectSide,
}: {
  book: ReturnType<typeof useBookLevels>;
  market: any;
  id: string;
} & AdvancedFormProps) {
  const { onToogleConnectExtension } = useSettingsProvider();
  const create = useCreateOrder();
  const readiness = useOrderReadiness(!!market);
  const gate = useSigningGate();
  const { side, amount, price, type } = draft;
  const patch = (change: Partial<AdvancedDraft>) => setDraft((current) => ({ ...current, ...change }));
  const [sending, setSending] = useState(false);
  const submitting = useRef(false);
  const [review, setReview] = useState<AdvancedReview | null>(null);
  const [, refreshClock] = useState(0);
  const { selectedAddresses: { mainAddress, tradeAddress } } = useProfile();
  const identity = JSON.stringify([mainAddress, tradeAddress]);
  const active = useRef<{ review: AdvancedReview; identity: string; shortcut: boolean; invalid: boolean } | null>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; active.current = null; };
  }, []);
  useEffect(() => {
    if (!review) return;
    const timer = window.setTimeout(() => refreshClock(n => n + 1), Math.max(0, review.createdAt + REVIEW_MAX_AGE_MS - Date.now()));
    return () => window.clearTimeout(timer);
  }, [review]);
  const latest = useRef({ market, draft, book, identity });
  latest.current = { market, draft, book, identity };
  function currentOrder() {
    const { market, draft, book } = latest.current;
    return captureOrder(market, draft, draft.type === "MARKET" ? book?.readCurrent() ?? null : null, Date.now());
  }
  const current = currentOrder();
  function stillApproved(ticket: AdvancedReview, actualMarket: Market, candidate = currentOrder()) {
    const held = active.current;
    if (!mounted.current || held?.review !== ticket) return false;
    if (held.identity !== latest.current.identity || !reviewMatches(ticket, candidate, Date.now()) || reviewMarketKey(actualMarket) !== ticket.marketKey ||
        (held.shortcut && !skipAdvancedReview())) held.invalid = true;
    return !held.invalid;
  }
  // A market that changes and then changes back still needs another approval.
  if (active.current) stillApproved(active.current.review, market, current);
  const writing = sending || gate.unlockFor !== null;
  const busy = writing || review !== null;
  const report = useRef(onBusyChange); report.current = onBusyChange;
  useEffect(() => { report.current(busy); return () => report.current(false); }, [busy]);
  const connected = useIsConnected();
  const coin = market?.baseAsset?.ticker?.trim();
  const quote = market?.quoteAsset?.ticker?.trim();
  const action = side === "Bid"
    ? (coin ? SIMPLE_TRADE.buyButton(coin) : TERMINAL.buyForm)
    : (coin ? SIMPLE_TRADE.sellButton(coin) : TERMINAL.sellForm);
  const amountProblem = describeAmountProblem(amount, {
    ticker: market?.baseAsset?.ticker,
  });
  // A limit order needs a price; a market order does not, so only complain
  // about the price field when it is actually in use.
  const priceProblem = type === "MARKET" ? null : describePriceProblem(price);

  function closeReview() {
    active.current = null;
    setReview(null);
  }
  function begin(forceReview = false) {
    if (writing || !readiness.canSubmit()) return;
    const ticket = currentOrder();
    if (!ticket) { refreshClock(n => n + 1); return; }
    const shortcut = !forceReview && skipAdvancedReview();
    active.current = { review: ticket, identity, shortcut, invalid: false };
    if (shortcut) void send(ticket);
    else setReview(ticket);
  }
  async function send(ticket: AdvancedReview) {
    if (submitting.current || !readiness.canSubmit()) return;
    const approvalValid = (actualMarket: Market) => stillApproved(ticket, actualMarket);
    const check = () => {
      if (approvalValid(latest.current.market)) return true;
      if (mounted.current && active.current?.review === ticket) {
        setReview(ticket);
        refreshClock(n => n + 1);
      }
      return false;
    };
    if (!check()) return;
    await gate.run(async () => {
      if (submitting.current || !check() || !readiness.canSubmit()) return;
      submitting.current = true;
      setSending(true);
      try {
        await create.mutateAsync({ ...ticket.order, approvalValid });
        if (mounted.current) { patch({ amount: "" }); closeReview(); }
      } catch (error) {
        // The provider reports the outcome. Only a proven pre-send expiry can reopen review.
        if (mounted.current && failureOf(error).reason === "order_review_changed" && active.current) {
          active.current.invalid = true;
          setReview(ticket);
        } else if (mounted.current) closeReview();
      } finally {
        submitting.current = false;
        if (mounted.current) setSending(false);
      }
    });
  }

  return (
    <Card className="flex flex-col py-3 px-[min(0.75rem,20px)] xl:px-[min(0.75rem,26px)] gap-3 h-fit">
      <fieldset disabled={busy} className="flex flex-col gap-3 min-w-0">
      {wide ? <h2 className="text-sm font-semibold">{side === "Bid" ? TERMINAL.buyForm : TERMINAL.sellForm}</h2> : <Segmented
        className="advanced-choices advanced-side"
        value={side}
        onChange={v => selectSide(v as Side)}
        items={[
          { value: "Bid", label: SIMPLE_TRADE.buy, side: "buy" },
          { value: "Ask", label: SIMPLE_TRADE.sell, side: "sell" },
        ]}
      />}
      <div role="group" aria-label={ORDER_OPTIONS.type}>
        <Tabs
          className="advanced-choices advanced-order-types"
          value={type}
          onChange={(v) => patch({ type: v as OrderType })}
          items={[
            { value: "LIMIT", label: ORDER_OPTIONS.limit },
            { value: "MARKET", label: ORDER_OPTIONS.market },
          ]}
        />
      </div>
      {type === "LIMIT" && (
        <LabeledInput fullLabel={ORDER_OPTIONS.fullPrice} unit={quote}
          label={TERMINAL.tradeColumn(HISTORY.tradePrice, quote)} value={price} onChange={(price) => patch({ price })} problem={priceProblem} />
      )}
      {type === "LIMIT" && <OrderOptions value={draft} onChange={patch} />}
      <LabeledInput amountSide={side} fullLabel={ORDER_OPTIONS.fullAmount} unit={coin}
        label={TERMINAL.tradeColumn(HISTORY.orderAmount, coin)} value={amount} onChange={(amount) => patch({ amount })} problem={amountProblem} autoFocus={focusAmount} />
      <OrderSizingControls market={market} draft={draft} book={type === "MARKET" ? book?.readCurrent() ?? null : book} connected={connected} onAmount={amount => patch({ amount })} />
      </fieldset>
      {type === "MARKET" && canSubmitAmount(amount) && !current && <p role="status" className="text-xs text-muted">{ORDER_OPTIONS.noQuote}</p>}
      {!review && <OrderReadinessStatus readiness={readiness} />}
      {connected ? (
        <>
          <Button
            full
            variant={side === "Bid" ? "buy" : "sell"}
            className="min-h-[44px]"
            data-advanced-submit
            aria-busy={create.isPending}
            onClick={() => begin()}
            disabled={
              create.isPending ||
              busy ||
              !readiness.ready ||
              !current || !canSubmitAmount(amount) ||
              (type !== "MARKET" && !canSubmitAmount(price))
            }
          >
            {create.isPending && <span aria-hidden="true" className="spinner !h-4 !w-4 shrink-0" />}
            {action}
          </Button>
          {review && <AdvancedOrderReview review={review} stale={active.current?.invalid === true} busy={writing}
            blocked={gate.blocked} readiness={readiness} canRefresh={!!current && readiness.ready}
            onBack={closeReview} onRefresh={() => begin(true)} onConfirm={() => void send(review)} />}
          {!review && gate.blocked && (
            <p role="alert" className="text-xs text-failure">
              {gate.blocked}
            </p>
          )}
          <UnlockModal
            open={gate.unlockFor !== null}
            account={gate.pair}
            purpose={SIMPLE_TRADE.unlockPurpose}
            onClose={gate.onDismiss}
            onUnlocked={gate.onUnlocked}
          />
        </>
      ) : (
        <Button full className="min-h-[44px]" onClick={() => onToogleConnectExtension(true)}>{TERMS.connectWallet}</Button>
      )}
    </Card>
  );
}

// Keep the typed string, including a leading dot, leading zeros or trailing
// zeros. Break from the decimal point outwards without adding characters.
function draftQuantity(value: string, unit: string) {
  // A paste with thousands of zeros can still be a valid decimal. Let
  // overflow-wrap handle it rather than creating one element per group.
  if (value.length > 256) return value + " " + unit;
  const [integer, fraction] = value.split(".");
  const first = integer.length % 3 || 3;
  const parts = [integer.slice(0, first)];
  for (let i = first; i < integer.length; i += 3) parts.push(integer.slice(i, i + 3));
  if (fraction !== undefined) {
    parts[parts.length - 1] += ".";
    for (let i = 0; i < fraction.length; i += 3) parts.push(fraction.slice(i, i + 3));
  }
  parts[parts.length - 1] += " " + unit;
  return parts.map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>);
}

/**
 * A price or amount field and its complaint.
 *
 * `problem` lives on the component rather than at each call site because the
 * Pro form computed both messages and rendered neither - the same "validated
 * and not wired" failure the handover records against OFE, one level down.
 * Putting the slot here means a caller that computes a problem cannot forget to
 * show it, since there is nowhere else for it to go.
 */
function LabeledInput({
  amountSide,
  fullLabel,
  unit,
  label,
  value,
  onChange,
  problem,
  autoFocus,
}: {
  amountSide?: Side;
  fullLabel: string;
  unit?: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  problem?: string | null;
  autoFocus?: boolean;
}) {
  const id = useId();
  const errorId = id + "-error";
  const fullId = id + "-full";
  const [clipped, setClipped] = useState(false);
  const exact = unit && !problem && canSubmitAmount(value) ? value : "";
  useLayoutEffect(() => {
    const field = document.getElementById(id);
    if (!field || !exact) {
      setClipped(false);
      return;
    }
    const measure = () => setClipped(field.scrollWidth > field.clientWidth);
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(field);
    document.fonts?.addEventListener("loadingdone", measure);
    return () => {
      observer?.disconnect();
      document.fonts?.removeEventListener("loadingdone", measure);
    };
  }, [id, exact]);

  const showFull = !!(clipped && exact && unit);
  useLayoutEffect(() => {
    // The full price can appear after focus has moved to Time in force or Amount. Keep
    // the following control in view without moving the cursor or the other draft.
    if (!showFull) return;
    const form = document.getElementById(id)?.closest("fieldset");
    const control = form?.querySelector(".advanced-sizing-control:focus") ??
      (!amountSide ? form?.querySelector(".duration-choice select:focus, [data-order-amount] input:focus") : null);
    control?.scrollIntoView?.({ block: "nearest" });
  }, [id, showFull, exact, amountSide]);

  return (
    <div data-order-amount={amountSide ? "" : undefined}>
      <div className="flex flex-wrap items-start gap-x-2 text-xs [overflow-wrap:anywhere] text-muted mb-1">
        <label htmlFor={id} className="min-w-0 flex-[1_1_6em]">{label}</label>
        {/* Repeat the group direction beside the field, keeping the visible
            label identical to the name used for voice input. */}
        {amountSide && (
          <span aria-hidden="true" className={cn("shrink-0 font-semibold", sideTone(amountSide))}>{tradeSide(amountSide)}</span>
        )}
      </div>
      <Input id={id} className={cn("advanced-entry", showFull && "text-ellipsis focus:text-clip")}
        aria-invalid={problem ? true : undefined} aria-describedby={problem ? errorId : showFull ? fullId : undefined}
        inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} placeholder="0.00" autoFocus={autoFocus} />
      {showFull && unit && (
        <p data-order-help={amountSide ? "amount" : undefined} className="mt-2 text-xs [overflow-wrap:anywhere]">
          {/* A description built from the break elements can add spaces inside the number. */}
          <span id={fullId} className="sr-only">{fullLabel} {exact} {unit}</span>
          <span aria-hidden="true" className="block text-muted">{fullLabel}</span>
          <span aria-hidden="true" className="block mono">{draftQuantity(exact, unit)}</span>
        </p>
      )}
      {problem && (
        <p id={errorId} role="alert" data-order-help={amountSide ? "amount" : undefined} className="text-xs [overflow-wrap:anywhere] text-failure mt-1">
          {problem}
        </p>
      )}
    </div>
  );
}

const waitingColumns = [
  TERMINAL.pair,
  HISTORY.side,
  HISTORY.tradePrice,
  WAITING_TRADES.remaining,
  HISTORY.orderStatus,
  TERMINAL.action,
];

function OrdersPanel({ market }: { market: any }) {
  const [tab, setTab] = useState("open");
  // Open orders belong to an account. Without one there is nothing to wait for,
  // and useOpenOrders reports itself as loading forever in that case.
  const connected = useIsConnected();
  const { openOrders, isLoading, isError, isPaused, refetch } = useOpenOrders(undefined, true);
  // A paused refresh may still carry cached orders. Keep every cancellation
  // path unavailable until the current account has a successful read.
  const read = { isConnected: connected, isLoading: isLoading || isPaused, isError, count: openOrders?.length ?? 0 };
  const state = resolveListState(read);
  const rows = state === "ready" ? openOrders : [];
  const tabs = useRef<HTMLDivElement>(null);
  const focusedRetry = useRef<HTMLButtonElement | null>(null);
  const offeredRetry = useRef(false);
  const message = useId();
  const retry = state === "failed" || (state === "loading" && offeredRetry.current);
  useLayoutEffect(() => {
    if (tab !== "open" || state !== "loading") offeredRetry.current = tab === "open" && state === "failed";
    // If recovery removes the focused button, keep Enter on the selected
    // tab, away from the order shortcut. Never interrupt edits elsewhere.
    if (focusedRetry.current && !focusedRetry.current.isConnected) {
      focusedRetry.current = null;
      if (tab === "open" && document.activeElement === document.body) {
        tabs.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.focus();
      }
    }
  });
  useLayoutEffect(() => {
    // The progress message can be several lines shorter than the failure.
    const button = focusedRetry.current;
    if (button && button === document.activeElement) button.scrollIntoView?.({ block: "center" });
  }, [state, isPaused]);
  // Bulk cancel uses the venue's account index. Individual eligibility does not determine its scope.
  const count = (state === "ready" || state === "empty") && rows.every(row => !!row.status)
    ? rows.filter(row => row.status === "OPEN").length : null;
  const requested = useRef(false);
  const [announcement, setAnnouncement] = useState("");
  useLayoutEffect(() => {
    // Only announce the first successful result of an explicit retry.
    // A subscription update, account change or different tab ends it.
    const completed = requested.current && tab === "open";
    if (state !== "loading" || tab !== "open") requested.current = false;
    if (completed && state === "empty") setAnnouncement(HISTORY.noWaiting);
    else if (completed && state === "ready" && count === rows.length) setAnnouncement(TERMINAL.waiting(count));
    else setAnnouncement("");
  }, [tab, state, count, rows.length]);
  const cancellable = rows.map(o => ({ orderId: o.orderId, market: marketId(o.market), status: o.status }));
  return (
    <Card className="flex flex-col min-h-[160px]">
      <div className="advanced-history-head px-[min(0.75rem,16px)] py-2 border-b border-border flex flex-wrap items-center justify-between gap-3">
        <div ref={tabs} role="group" aria-label={HISTORY.lists} className="min-w-0 max-w-full">
          <Tabs
            className="advanced-choices advanced-history"
            value={tab}
            onChange={setTab}
            items={[
              { value: "open", label: TERMINAL.waitingTrades },
              { value: "orders", label: TERMINAL.orderHistory },
              { value: "trades", label: TERMINAL.tradeHistory },
              { value: "balances", label: TERMS.funds },
            ]}
          />
        </div>
        <span aria-live="polite" aria-atomic="true" className="sr-only">{announcement}</span>
        {tab === "open" && <>
          <CancelAllOrdersButton orders={cancellable} market={market.id} marketLabel={market.name} />
          <AllMarketsCancel count={count} />
        </>}
      </div>
      <div
        data-waiting-state={tab === "open" ? state : undefined}
        data-history-panel={tab === "open" ? undefined : tab}
        className="flex-1 overflow-auto"
      >
        {tab === "open" && (
          <>
            {retry || (connected && isPaused) ? (
              <div className="waiting-status text-center text-xs my-8 px-[4px] [overflow-wrap:anywhere]">
                <div id={state === "failed" ? message : undefined}>
                  {isPaused ? (
                    <p role="status" id={message} className="text-muted">{TERMINAL.tradesPaused}</p>
                  ) : state === "loading" ? (
                    <p role="status" aria-label={SHELL.loading} className="text-muted"><span id={message}>{WAITING_TRADES.checking}</span></p>
                  ) : (
                    <ListState {...read} emptyText={HISTORY.noWaiting} className="waiting-status !m-0 !p-0" />
                  )}
                </div>
                {retry && refetch && (
                  <button
                    type="button"
                    className="waiting-retry trade-focus mt-[8px] min-h-[44px] min-w-[44px] max-w-full px-[4px] text-sm font-semibold
                      underline underline-offset-4 hover:bg-surface-2 aria-disabled:text-muted aria-disabled:no-underline"
                    aria-describedby={message}
                    aria-disabled={state === "loading"}
                    onFocus={event => { focusedRetry.current = event.currentTarget; }}
                    onBlur={event => {
                      const target = event.currentTarget;
                      queueMicrotask(() => {
                        if (focusedRetry.current === target && document.activeElement !== target) focusedRetry.current = null;
                      });
                    }}
                    onClick={() => {
                      if (state !== "failed") return;
                      requested.current = true;
                      void refetch({ cancelRefetch: false });
                    }}
                  >
                    {SHELL.tryAgain}
                  </button>
                )}
              </div>
            ) : (
              <ListState {...read} emptyText={HISTORY.noWaiting}
                className="waiting-status text-center text-sm my-8 [overflow-wrap:anywhere]" />
            )}
            <div role="table" aria-label={TERMINAL.waitingTrades} className="waiting-table">
              <div role="row" className="waiting-head grid gap-2 px-3 py-2 text-xs text-muted">
                {waitingColumns.map(label => <span key={label} role="columnheader">{label}</span>)}
              </div>
              {rows.map((o: any, i: number) => {
                return (
                  <div key={o.orderId ?? o.id ?? i} role="row" className="waiting-row grid gap-2 px-3 py-2 text-xs border-t border-border/50 items-center">
                    {/*
                      o.market is the market OBJECT, not a string. Rendering it
                      directly is what threw "Objects are not valid as a React
                      child" and blanked the app.
                    */}
                    <span role="cell" data-label={waitingColumns[0]}>{marketLabel(o.market)}</span>
                    <span role="cell" data-label={waitingColumns[1]} className={sideTone(o.side)}>{tradeSide(o.side) ?? UNKNOWN_FIGURE}</span>
                    <span role="cell" data-label={waitingColumns[2]} className="text-right mono [overflow-wrap:anywhere]">
                      <span>{tradeFigure(historyPrice(o), o.market?.quotePrecision)}</span>
                    </span>
                    <span role="cell" data-label={waitingColumns[3]} className="text-right mono [overflow-wrap:anywhere]">
                      <span>{tradeFigure(remainingAmount(o), o.market?.basePrecision)}</span>
                    </span>
                    <span role="cell" data-label={waitingColumns[4]} className="text-right text-muted">{orderStatusText(o.status)}</span>
                    <span role="cell" data-label={waitingColumns[5]} className="text-right">
                      <CancelOrderButton
                        order={{
                          orderId: o.orderId ?? o.id,
                          // Also the object. Passing it straight through left
                          // cancel permanently disabled: the eligibility check
                          // could not parse a market from it and said so.
                          market: marketId(o.market),
                          status: o.status,
                        }}
                      />
                    </span>
                  </div>
                );
              })}
            </div>
          </>
        )}
        <Suspense fallback={<Spinner />}>
        {(tab === "orders" || tab === "trades") && <>
          <p className="px-3 py-2 text-xs text-muted">{TERMINAL.coverage}</p>
          {tab === "orders" ? <OrderHistory /> : <TradeHistory />}
        </>}
        {tab === "balances" && (connected ? <WalletOverview /> : <p className="px-[8px] py-1 [overflow-wrap:anywhere]">{FUNDS.connect}</p>)}
        </Suspense>
      </div>
    </Card>
  );
}
