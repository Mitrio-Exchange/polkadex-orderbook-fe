import { useMemo, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useMarkets, useOrderbook, useRecentTrades, useOpenOrders } from "@orderbook/core/hooks";
import { useCreateOrder } from "@orderbook/core/hooks";
import { getCurrentMarket } from "@orderbook/core/helpers";
import { defaultConfig } from "@orderbook/core/config";
import { useSettingsProvider } from "@orderbook/core/providers/public/settings";

import { Card, Segmented, Button, Input, Tabs, Spinner, cn } from "@/ui";
import { num } from "@/lib/format";
import { ListState } from "@/components/common/ListState";
import { CancelOrderButton } from "@/components/trading/CancelOrderButton";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import { marketReadiness, marketUnavailableMessage } from "@/lib/trading/marketState";
import { marketId, marketLabel } from "@/lib/trading/marketRef";
import { isAbsent, tickerChange, tickerNumber } from "@/lib/trading/tickerDisplay";
import { WALLET } from "@/lib/routes/wallet";
import { amountForDisplay, canSubmitAmount, describeAmountProblem } from "@/lib/amount/amountInput";
import { useSigningGate } from "@/lib/account/useSigningGate";
import { UnlockModal } from "@/components/account/UnlockModal";
import { useIsConnected } from "@/lib/account/useIsConnected";
import { CancelAllOrdersButton } from "@/components/trading/CancelAllOrdersButton";
import { fillIntent, type BookRow, type OrderType } from "@/lib/trading/clickToFill";
import { OrderbookSide } from "@/components/trading/OrderbookSide";
import { PriceChart } from "@/components/trading/PriceChart";

export function Trade() {
  const { id = defaultConfig.landingPageMarket } = useParams();
  const { list, loading: marketsLoading } = useMarkets();
  const market = useMemo(() => getCurrentMarket(list, id), [list, id]);
  // Default to the Simple view - an amount-only buy/sell in front of the Pro terminal.
  // Both share the SAME useCreateOrder data layer; Simple just hides the precision controls.
  const [mode, setMode] = useState<"simple" | "pro">("simple");
  /*
    Decided once, for BOTH modes. Until 2026-10-02 the market lookup never said
    "not found" (it fell back to the first market), so an unknown id never
    reached Pro's own check. Now that it does, Simple - the default - must not
    render an empty form whose Buy button silently does nothing.
  */
  const unknown = marketReadiness(market, id, marketsLoading).state === "unknown";

  return (
    <div className="flex-1 flex flex-col">
      <MarketBar market={market} id={id} mode={mode} setMode={setMode} />
      {unknown ? (
        <MarketUnavailable id={id} />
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
            <SimpleTrade market={market} onPro={() => setMode("pro")} />
          ) : (
            <ProGate market={market} id={id} isLoading={marketsLoading} />
          )}
        </>
      )}
    </div>
  );
}

/** A link to a market that does not exist: say so, and offer the way out. */
function MarketUnavailable({ id }: { id: string }) {
  return (
    <div className="flex-1 px-6 py-20 text-center">
      <p role="alert" className="text-sm text-down">
        {marketUnavailableMessage(id)}
      </p>
      <Link to="/markets" className="inline-block mt-4 text-sm text-accent-2 hover:underline">
        Browse markets
      </Link>
    </div>
  );
}

/** Full pro terminal: chart, open orders, order book, and the limit/market order form. */
function ProGate({
  market,
  id,
  isLoading,
}: {
  market: any;
  id: string;
  isLoading: boolean;
}) {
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
      <div role="alert" className="flex-1 px-6 py-20 text-center text-sm text-down">
        {marketUnavailableMessage(readiness.id)}
      </div>
    );
  }

  // The boundary is belt AND braces. The gate stops the failure we diagnosed;
  // the boundary stops the NEXT one from blanking the app, which is the part
  // that made this bug expensive to report.
  return (
    <ErrorBoundary label="The Pro terminal">
      <ProTerminal market={market} id={id} />
    </ErrorBoundary>
  );
}

function ProTerminal({ market, id }: { market: any; id: string }) {
  /*
    PRICE AND TYPE LIVE HERE, NOT IN THE ORDER FORM.

    They were PlaceOrder's own state. Click-to-fill (E12-S10) needs the order
    book to set them, and the book is a sibling - so they are lifted to the
    nearest common parent rather than pushed sideways through a ref or an event
    bus. Everything else about the form stays where it was.
  */
  const [price, setPrice] = useState("");
  const [type, setType] = useState<OrderType>("LIMIT");
  /*
    Announced to assistive technology only.

    A sighted user SEES the type tab move to Limit and the price field appear,
    which is what makes changing it on their behalf acceptable at all. A screen
    reader user sees none of that, so the same change has to be spoken. Empty
    unless a click actually changed something (`switchedType`), because a live
    region that fires on every click becomes noise and gets tuned out.
  */
  const [announcement, setAnnouncement] = useState("");

  const pickPrice = (row: BookRow) => {
    const intent = fillIntent(row, type);
    // Null means the row has no usable price. Doing nothing is deliberate:
    // filling "0" would put a real number in a price field, and filling ""
    // would wipe a price the user had already typed. See clickToFill.ts.
    if (!intent) return;
    setPrice(intent.price);
    setType(intent.type);
    setAnnouncement(
      intent.switchedType
        ? `Price set to ${intent.price}. Order type switched to limit.`
        : ""
    );
  };

  return (
    <div className="flex-1 grid gap-2 p-2 lg:grid-cols-[1fr_320px_300px] grid-cols-1">
      <div className="flex flex-col gap-2 min-w-0">
        <Chart market={market} />
        <OrdersPanel market={market} />
      </div>
      <OrderbookPanel
        market={market}
        id={id}
        onPickPrice={pickPrice}
        quoteTicker={market?.quoteAsset?.ticker}
      />
      <PlaceOrder
        market={market}
        id={id}
        price={price}
        setPrice={setPrice}
        type={type}
        setType={setType}
      />
      <span aria-live="polite" className="sr-only">
        {announcement}
      </span>
    </div>
  );
}

/**
 * Simple view - one amount field, market order at the best available price. Same
 * useCreateOrder call as Pro (orderType "MARKET", price "0") - no order-book or
 * limit-price controls. This is the "ease of use" front door.
 */
function SimpleTrade({ market, onPro }: { market: any; onPro: () => void }) {
  const { onToogleConnectExtension } = useSettingsProvider();
  const create = useCreateOrder();
  const gate = useSigningGate();
  const [side, setSide] = useState<"Bid" | "Ask">("Bid");
  const [amount, setAmount] = useState("");

  const connected = useIsConnected();
  const headline = tickerChange(market?.price_change_percent_num);
  const base = market?.baseAsset?.ticker || "";
  const quote = market?.quoteAsset?.ticker || "";
  /*
    NOT user input - this is the ticker's last price, and `?? "0"` was the
    "unknown rendered as zero" defect surviving in arithmetic after
    tickerDisplay.ts fixed it for display. An absent last price makes the
    estimated cost meaningless, so it is 0 here only to keep the estimate a
    number; the estimate line itself is suppressed when we have no price.
  */
  const lastKnown = !isAbsent(market?.last);
  const last = lastKnown ? Number(market?.last) : 0;
  /*
    `parseFloat(amount) || 0` turned junk into a valid-looking zero, so "abc"
    became an order of size 0 and an estimated cost of 0 rather than a rejected
    input. amountForDisplay keeps the estimate rendering a number while the user
    types; canSubmitAmount is what decides whether it may be sent.
  */
  const amt = amountForDisplay(amount);
  const amountProblem = describeAmountProblem(amount, { ticker: base });
  const estTotal = amt * last;

  /*
    Gated for the same reason cancel and withdraw are, plus one specific to
    placing an order: a trading account registered on chain is visible to EVERY
    browser, but only the one that generated it holds the key. Selecting such an
    account and pressing Buy previously produced "Invalid trading account" from
    the engine, at signing time, after the user had committed to a price.

    The gate answers before the write instead of after it.
  */
  async function submit() {
    if (!market) return;
    await gate.run(async () => {
      try {
        await create.mutateAsync({
          symbol: [market.baseAsset.id, market.quoteAsset.id],
          side,
          price: "0",
          orderType: "MARKET",
          amount: amt,
          market,
        });
        setAmount("");
      } catch {
        /* errors surfaced via provider toast */
      }
    });
  }

  return (
    <div className="flex-1 grid place-items-center p-4">
      <Card className="w-full max-w-md p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm text-muted">{base}/{quote}</div>
            <div className="text-3xl font-bold mono">{tickerNumber(market?.last)}</div>
          </div>
          <span
            className={cn(
              "text-sm font-semibold mono",
              headline.tone === "up" ? "text-up" : headline.tone === "down" ? "text-down" : "text-muted"
            )}
          >
            {headline.text}
          </span>
        </div>

        <Segmented
          value={side}
          onChange={(v) => setSide(v as any)}
          items={[
            { value: "Bid", label: `Buy ${base}` },
            { value: "Ask", label: `Sell ${base}` },
          ]}
        />

        <div>
          <div className="text-[11px] text-muted mb-1">Amount ({base})</div>
          <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
          {amountProblem && (
            <p role="alert" className="text-[11px] text-down mt-1">
              {amountProblem}
            </p>
          )}
        </div>

        <div className="flex justify-between text-xs text-muted">
          <span>{side === "Bid" ? "Est. cost" : "Est. receive"}</span>
          {/*
            An estimate computed from a price we do not have is not an estimate.
            Showing "0 USDT" next to "Est. cost" is the same lie as a ticker
            printing 0 - it reads as a fact about the market.
          */}
          <span className="mono">
            {lastKnown ? `≈ ${num(estTotal)} ${quote}` : `Unknown until a price is available`}
          </span>
        </div>

        {connected ? (
          <Button
            full
            variant={side === "Bid" ? "success" : "danger"}
            onClick={submit}
            disabled={create.isPending || !canSubmitAmount(amount, { ticker: base })}
          >
            {create.isPending ? <Spinner className="w-4 h-4" /> : `${side === "Bid" ? "Buy" : "Sell"} ${base}`}
          </Button>
        ) : (
          <Button full onClick={() => onToogleConnectExtension(true)}>Connect Wallet</Button>
        )}

        {gate.blocked && (
          <p role="alert" className="text-[11px] text-down text-center">
            {gate.blocked}
          </p>
        )}
        <UnlockModal
          open={gate.unlockFor !== null}
          account={gate.pair}
          purpose="place this order"
          onClose={gate.onDismiss}
          onUnlocked={gate.onUnlocked}
        />
        <p className="text-[11px] text-muted text-center">Market order, filled at the best available price.</p>
        <button className="text-xs text-muted hover:text-text mx-auto transition" onClick={onPro}>
          Switch to Pro terminal →
        </button>
      </Card>
    </div>
  );
}

function MarketBar({
  market,
  id,
  mode,
  setMode,
}: {
  market: any;
  id: string;
  mode: "simple" | "pro";
  setMode: (m: "simple" | "pro") => void;
}) {
  const navigate = useNavigate();
  const change = tickerChange(market?.price_change_percent_num);
  return (
    <div className="flex items-center gap-6 px-4 h-16 border-b border-border overflow-x-auto no-scrollbar">
      <select
        value={id}
        onChange={(e) => navigate(`/trading/${e.target.value}`)}
        className="bg-transparent text-lg font-bold outline-none cursor-pointer"
      >
        <option value={id}>{market?.name || id}</option>
      </select>
      <Stat label="Last" value={tickerNumber(market?.last)} />
      <Stat
        label="24h"
        value={change.text}
        // "unknown" and "flat" both fall through to the neutral tone. The old
        // expression was `>= 0 ? "up" : "down"`, and `undefined >= 0` is false,
        // so a market with no ticker data was painted as a loss.
        tone={change.tone === "up" ? "up" : change.tone === "down" ? "down" : undefined}
      />
      <Stat label="24h Volume" value={tickerNumber(market?.volume, 0)} />
      <div className="ml-auto shrink-0">
        <Segmented
          value={mode}
          onChange={(v) => setMode(v as "simple" | "pro")}
          items={[
            { value: "simple", label: "Simple" },
            { value: "pro", label: "Pro" },
          ]}
        />
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "up" | "down" }) {
  return (
    <div className="flex flex-col">
      <span className="text-[11px] text-muted">{label}</span>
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

function OrderbookPanel({
  market,
  id,
  onPickPrice,
  quoteTicker,
}: {
  market: any;
  id: string;
  onPickPrice: (row: BookRow) => void;
  quoteTicker?: string | null;
}) {
  const ob = useOrderbook(market?.id || id) as any;
  const { list: trades } = useRecentTrades(market?.id || id) as any;
  // useOrderbook lists asks highest first; the 12 best are its last 12, and kept in that order
  // the best ask sits next to the mid price.
  const asks: any[] = (ob?.asks || []).slice(-12);
  const bids: any[] = (ob?.bids || []).slice(0, 12);

  return (
    <Card className="flex flex-col overflow-hidden">
      <div className="px-3 py-2 text-xs font-semibold text-muted border-b border-border flex justify-between">
        <span>Order book</span>
        <span>{market?.quoteAsset?.ticker}</span>
      </div>
      <div className="grid grid-cols-2 px-3 py-1.5 text-[11px] text-muted">
        <span>Price</span>
        <span className="text-right">Size</span>
      </div>
      <OrderbookSide rows={asks} tone="down" onPick={onPickPrice} quoteTicker={quoteTicker} />
      {/*
        The mid-price sits between the asks and the bids, so a "0" here reads as
        a real quote rather than a gap. It was showing 0 on a book that had
        live orders in it.
      */}
      <div className="px-3 py-2 text-center font-bold mono border-y border-border">
        {tickerNumber(market?.last)}
      </div>
      <OrderbookSide rows={bids} tone="up" onPick={onPickPrice} quoteTicker={quoteTicker} />
      <div className="px-3 py-2 text-xs font-semibold text-muted border-t border-border">Recent trades</div>
      <div className="max-h-40 overflow-y-auto no-scrollbar">
        {(trades || []).slice(0, 20).map((t: any, i: number) => (
          <div key={i} className="grid grid-cols-2 px-3 py-1 text-xs">
            <span className={cn("mono", (t.price_change ?? 0) < 0 ? "text-down" : "text-up")}>
              {num(t.price ?? t[0])}
            </span>
            <span className="text-right mono text-muted">{num(t.qty ?? t.amount ?? t[1])}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

function PlaceOrder({
  market,
  id,
  price,
  setPrice,
  type,
  setType,
}: {
  market: any;
  id: string;
  // Owned by ProTerminal so the order book can fill them. See E12-S10.
  price: string;
  setPrice: (v: string) => void;
  type: OrderType;
  setType: (v: OrderType) => void;
}) {
  const { onToogleConnectExtension } = useSettingsProvider();
  const create = useCreateOrder();
  const gate = useSigningGate();
  const [side, setSide] = useState<"Bid" | "Ask">("Bid");
  const [amount, setAmount] = useState("");
  const connected = useIsConnected();
  const total = amountForDisplay(price) * amountForDisplay(amount);
  const amountProblem = describeAmountProblem(amount, {
    ticker: market?.baseAsset?.ticker,
  });
  // A limit order needs a price; a market order does not, so only complain
  // about the price field when it is actually in use.
  const priceProblem =
    type === "MARKET"
      ? null
      : describeAmountProblem(price, { ticker: market?.quoteAsset?.ticker });

  async function submit() {
    if (!market) return;
    // Same gate as the Simple panel. Two order forms that disagree about
    // whether an account can sign is how one of them ends up wrong.
    await gate.run(async () => {
      try {
        await create.mutateAsync({
          symbol: [market.baseAsset.id, market.quoteAsset.id],
          side,
          price: type === "MARKET" ? "0" : price,
          orderType: type,
          amount: parseFloat(amount),
          market,
        });
        setAmount("");
      } catch {
        /* errors surfaced via provider toast */
      }
    });
  }

  return (
    <Card className="flex flex-col p-3 gap-3 h-fit">
      <Segmented
        value={side}
        onChange={(v) => setSide(v as any)}
        items={[
          { value: "Bid", label: "Buy" },
          { value: "Ask", label: "Sell" },
        ]}
      />
      <Tabs
        value={type}
        onChange={(v) => setType(v as any)}
        items={[
          { value: "LIMIT", label: "Limit" },
          { value: "MARKET", label: "Market" },
        ]}
      />
      {type === "LIMIT" && (
        <LabeledInput label={`Price (${market?.quoteAsset?.ticker || ""})`} value={price} onChange={setPrice} problem={priceProblem} />
      )}
      <LabeledInput label={`Amount (${market?.baseAsset?.ticker || ""})`} value={amount} onChange={setAmount} problem={amountProblem} />
      <div className="flex justify-between text-xs text-muted">
        <span>Total</span>
        <span className="mono">{num(total)} {market?.quoteAsset?.ticker}</span>
      </div>
      {connected ? (
        <>
          <Button
            full
            variant={side === "Bid" ? "success" : "danger"}
            onClick={submit}
            disabled={
              create.isPending ||
              !canSubmitAmount(amount) ||
              (type !== "MARKET" && !canSubmitAmount(price))
            }
          >
            {create.isPending ? <Spinner className="w-4 h-4" /> : `${side === "Bid" ? "Buy" : "Sell"} ${market?.baseAsset?.ticker || ""}`}
          </Button>
          {gate.blocked && (
            <p role="alert" className="text-[11px] text-down">
              {gate.blocked}
            </p>
          )}
          <UnlockModal
            open={gate.unlockFor !== null}
            account={gate.pair}
            purpose="place this order"
            onClose={gate.onDismiss}
            onUnlocked={gate.onUnlocked}
          />
        </>
      ) : (
        <Button full onClick={() => onToogleConnectExtension(true)}>Connect Wallet</Button>
      )}
    </Card>
  );
}

/**
 * An amount field and its complaint.
 *
 * `problem` lives on the component rather than at each call site because the
 * Pro form computed both messages and rendered neither - the same "validated
 * and not wired" failure the handover records against OFE, one level down.
 * Putting the slot here means a caller that computes a problem cannot forget to
 * show it, since there is nowhere else for it to go.
 */
function LabeledInput({
  label,
  value,
  onChange,
  problem,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  problem?: string | null;
}) {
  return (
    <div>
      <div className="text-[11px] text-muted mb-1">{label}</div>
      <Input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} placeholder="0.00" />
      {problem && (
        <p role="alert" className="text-[11px] text-down mt-1">
          {problem}
        </p>
      )}
    </div>
  );
}

function OrdersPanel({ market }: { market: any }) {
  const [tab, setTab] = useState("open");
  // Open orders belong to an account. Without one there is nothing to wait for,
  // and useOpenOrders reports itself as loading forever in that case.
  const connected = useIsConnected();
  const { openOrders, isLoading, isError } = useOpenOrders(market?.id);
  // MM could place an order and not cancel one - the app let a user create an
  // obligation with no way to retract it. The eligibility rule and the error
  // wording live in @/lib/orders/cancellable so every table that grows a cancel
  // button answers the question the same way.

  return (
    <Card className="flex flex-col min-h-[160px]">
      <div className="px-3 py-2 border-b border-border flex items-center justify-between gap-3">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { value: "open", label: "Open orders" },
            { value: "balances", label: "Balances" },
          ]}
        />
        {/*
          Cancel-all lives here because THIS screen has exactly one market in
          view, which is the only context in which one call can honestly claim
          to cancel everything shown. It renders nothing when there is nothing
          to cancel, so the panel header is unchanged in the common case.

          Activity deliberately does NOT get this control: it lists every
          market, and `cancelAllScope` returns `ambiguous` there rather than
          cancelling whichever market happened to be first.
        */}
        {tab === "open" && (
          <CancelAllOrdersButton
            orders={(openOrders || []).map((o: any) => ({
              orderId: o.orderId ?? o.id,
              // The market is an OBJECT here, not a string - passing it straight
              // through is what left single-cancel permanently disabled once.
              market: marketId(o.market) ?? market?.id,
              status: o.status,
            }))}
            market={market?.id ?? null}
            marketLabel={market?.name}
          />
        )}
      </div>
      <div className="flex-1 overflow-auto">
        {tab === "open" && (
          <>
            <div className="grid grid-cols-6 gap-2 px-3 py-2 text-[11px] text-muted">
              <span>Pair</span><span>Side</span><span className="text-right">Price</span><span className="text-right">Amount</span><span className="text-right">Status</span><span className="text-right">Action</span>
            </div>
            {/*
              This read `!isLoading && length === 0 -> "No open orders"`, which
              says "you have none" when the truth is "we could not find out".
              ListState checks failure BEFORE emptiness; see
              src/lib/lists/listState.ts.
            */}
            <ListState
              // Without this the panel spins forever for a signed-out visitor:
              // useOpenOrders returns `isLoading: !shouldFetchOpenOrders || ...`,
              // so no account means permanently loading.
              isConnected={connected}
              isLoading={isLoading}
              isError={isError}
              count={(openOrders || []).length}
              emptyText="No open orders"
              className="text-center text-sm py-8"
            />
            {(openOrders || []).map((o: any, i: number) => {
              return (
                <div key={o.orderId ?? o.id ?? i} className="grid grid-cols-6 gap-2 px-3 py-2 text-xs border-t border-border/50 items-center">
                  {/*
                    o.market is the market OBJECT, not a string. Rendering it
                    directly is what threw "Objects are not valid as a React
                    child" and blanked the app.
                  */}
                  <span>{marketLabel(o.market, market?.name)}</span>
                  <span className={o.side === "Bid" ? "text-up" : "text-down"}>{o.side === "Bid" ? "Buy" : "Sell"}</span>
                  <span className="text-right mono">{num(o.price)}</span>
                  <span className="text-right mono">{num(o.quantity)}</span>
                  <span className="text-right text-muted">{o.status ?? "OPEN"}</span>
                  <span className="text-right">
                    <CancelOrderButton
                      order={{
                        orderId: o.orderId ?? o.id,
                        // Also the object. Passing it straight through left
                        // cancel permanently disabled: the eligibility check
                        // could not parse a market from it and said so.
                        market: marketId(o.market) ?? market?.id,
                        status: o.status,
                      }}
                    />
                  </span>
                </div>
              );
            })}
          </>
        )}
        {tab === "balances" && (
          <div className="text-center text-sm py-8">
            {/* An empty state that offers the action resolving it, per UX
                learnings 5.3 - the old copy named a page that no longer
                exists, which is 5.2's broken link in prose form. */}
            <p className="text-muted">Your funding and trading balances are on one screen.</p>
            <Link to={WALLET.root} className="text-accent-2 font-semibold text-xs">
              Open wallet
            </Link>
          </div>
        )}
      </div>
    </Card>
  );
}
