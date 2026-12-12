import { useEffect, useRef, useState } from "react";
import type { Asset, Market } from "@orderbook/core/utils/orderbookService/types";
import type { DeviceApproval, DeviceSetupFacts } from "@orderbook/core/utils/orderbookService/venue/deviceRegistration";
import { amountText } from "@/lib/trade/display";
import { buildDeviceScope, DeviceScopeError, deviceAmountText, DEVICE_LIMITS, quoteMarkets, scopePlan } from "@/lib/account/deviceScope";
import { DEVICE_SETUP as T } from "@/copy/deviceSetup";
import { SETUP_REVIEW as S } from "@/copy/setupReview";
import { Button } from "@/ui";
import { SetupRetry } from "@/lib/account/setupOutcome";
import { unitsText } from "@orderbook/core/utils/orderbookService/venue/units";

type Review = { approval: DeviceApproval; quote: Asset; fee: string | null };
export type DeviceSetupProps = {
  markets: Market[]; facts: DeviceSetupFacts; sponsorEnabled: boolean;
  native: { symbol: string; decimals: number };
  /** The quote coin of the market the user came from; null when it is not known. */
  quote: string | null;
  onConfirm: (approval: DeviceApproval) => Promise<void>;
  onEstimate: (approval: DeviceApproval) => Promise<string>;
  onBack: () => void;
  resume?: DeviceApproval;
};

const quoteOf = (markets: Market[], id: string | null | undefined): Asset | undefined =>
  markets.find((m) => m.quoteAsset?.id === id)?.quoteAsset;
export const savedQuote = (markets: Market[], resume?: DeviceApproval): Asset | undefined =>
  resume && markets.find(m => resume.scope.markets.includes(m.id.replace("-", "_")))?.quoteAsset;

/**
 * Setting up this device (stories A3 and D1, sprint 4).
 *
 * A first visit opens on ONE review screen: decision D7's limits for every
 * market priced in the coin of the market the user came from, who pays, and
 * one button. "Change limits" opens the form that used to come first. Nothing
 * asks the wallet until the user confirms a review.
 */
export function DeviceSetup({ markets, facts, sponsorEnabled, native, quote, onConfirm, onEstimate, onBack, resume }: DeviceSetupProps) {
  const [quoteId, setQuoteId] = useState(() =>
    savedQuote(markets, resume)?.id ?? quoteOf(markets, quote)?.id ?? markets[0]?.quoteAsset?.id ?? "");
  const [perOrder, setPerOrder] = useState<string>(DEVICE_LIMITS.perOrder);
  const [rolling, setRolling] = useState<string>(DEVICE_LIMITS.rolling);
  const [mode, setMode] = useState<DeviceApproval["mode"]>(sponsorEnabled && facts.sponsorEligible ? "sponsored" : "direct");
  const [review, setReview] = useState<Review | null>(() => {
    const previous = savedQuote(markets, resume);
    return resume && previous ? { approval: resume, quote: previous, fee: null } : null;
  });
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(resume ? T.pending : null);
  const [feeFailed, setFeeFailed] = useState(false);
  const [pending, setPending] = useState(!!resume);
  const [mismatch, setMismatch] = useState(false);
  const [retryReview, setRetryReview] = useState(false);
  const inFlight = useRef(false);
  const selector = useRef<HTMLSelectElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const wasEditing = useRef(false);
  const retryingFee = useRef(false);
  useEffect(() => {
    const changed = editing !== wasEditing.current || (retryingFee.current && !!review);
    if (review || editing) retryingFee.current = false;
    wasEditing.current = editing;
    // An estimate can finish after the user has moved to another control.
    const destination = editing ? selector.current : heading.current;
    if (!changed || !destination) return;
    // DialogPanel may have caught focus when the old button was disabled.
    const active = document.activeElement;
    if (active === document.body || active === destination.closest('[role="dialog"]')) destination.focus();
  }, [editing, review]);

  const plan = scopePlan(markets, quote);
  const chosen = quoteOf(markets, quoteId);
  const money = (raw: bigint | string | null | undefined, decimals: number) => deviceAmountText(raw ?? "0", decimals);
  const windowHours = facts.blockTimeMs ? facts.dailyWindow * facts.blockTimeMs / 3_600_000 : null;
  const target = "min-h-[44px] min-w-[44px]";
  const inputClass = `${target} w-full rounded-lg border border-border bg-surface-2 p-2 text-sm`;

  const prepare = async (input: { quote: Asset; markets: string[]; perOrder: string; rolling: string; mode: DeviceApproval["mode"] }) => {
    if (inFlight.current) return;
    setError(null);
    setFeeFailed(false);
    let approval: DeviceApproval;
    try {
      approval = { mode: input.mode, scope: buildDeviceScope({ markets: input.markets, quoteDecimals: input.quote.decimal,
        perOrder: input.perOrder, rolling: input.rolling, block: facts.block, dailyWindow: facts.dailyWindow }) };
    } catch (error) {
      setError(error instanceof DeviceScopeError ? error.message : T.invalid);
      return;
    }
    inFlight.current = true;
    setBusy(true);
    try {
      const fee = input.mode === "direct" ? await onEstimate(approval) : null;
      setReview({ approval, quote: input.quote, fee });
      setEditing(false);
    } catch { setFeeFailed(true); }
    finally { inFlight.current = false; setBusy(false); }
  };
  const prepareDefaults = () => {
    const coin = quoteOf(markets, quote);
    if (plan.state !== "ready" || !coin) return;
    void prepare({ quote: coin, markets: plan.markets, perOrder: DEVICE_LIMITS.perOrder, rolling: DEVICE_LIMITS.rolling, mode });
  };
  // The one review is the first screen: build it from D7's defaults once, with no wallet request.
  useEffect(() => { if (!resume) prepareDefaults(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const prepareForm = () => {
    if (!chosen) return;
    // A coin with more markets than one scope may list is its own refusal, not a bad amount.
    if (scopePlan(markets, chosen.id).state === "too_many") { setError(S.tooMany); return; }
    void prepare({ quote: chosen, markets: quoteMarkets(markets, chosen.id), perOrder, rolling, mode });
  };

  const confirm = async () => {
    if (!review || inFlight.current || mismatch) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try { await onConfirm(pending ? { ...review.approval, checkOnly: true } : review.approval); }
    catch (e) {
      if (e instanceof SetupRetry) {
        setPending(false);
        setReview(null);
        setEditing(true);
        setRetryReview(true);
        setQuoteId(review.quote.id);
        setMode(review.approval.mode);
        setPerOrder(unitsText(review.approval.scope.max_order_notional!, review.quote.decimal));
        setRolling(unitsText(review.approval.scope.daily_notional!, review.quote.decimal));
        setError(T.errors[e.reason as keyof typeof T.errors]);
        return;
      }
      const failure = e as { kind?: string; reason?: string } | null;
      const name = failure?.reason ?? failure?.kind ?? "unknown";
      if (name === "setup_unreadable") {
        setPending(true);
        setError(T.savedUnreadable);
        return;
      }
      const localHelp = {
        setup_storage: T.storage, setup_other_tab: T.otherTab, setup_no_locks: T.noLocks,
        setup_store_unavailable: T.keyStoreUnavailable, setup_wallet_missing: T.walletMissing, setup_restore_key: T.restoreKey,
      };
      if (Object.prototype.hasOwnProperty.call(localHelp, name)) {
        setError(localHelp[name as keyof typeof localHelp]);
        return;
      }
      const known = Object.prototype.hasOwnProperty.call(T.errors, name) ? T.errors[name as keyof typeof T.errors] : undefined;
      const uncertain = !known || ["proxy_registered", "authorisation_used"].includes(name);
      setPending(uncertain || pending);
      setMismatch(name === "setup_mismatch");
      setError(uncertain ? T.pending : known);
    } finally { inFlight.current = false; setBusy(false); }
  };

  const changeLimits = <button type="button" className={`${target} text-sm text-accent-2 font-semibold self-start`} disabled={busy}
    onClick={() => { setReview(null); setError(null); setFeeFailed(false); setEditing(true); }}>{S.changeLimits}</button>;
  const marketNames = (ids: string[]) => ids.map((id) => markets.find((m) => m.id.replace("-", "_") === id)?.name ?? id).join(", ");
  const planProblem = plan.state === "no_markets" ? S.noMarkets : plan.state === "unknown_quote" ? S.unknownQuote
    : plan.state === "too_many" ? S.tooMany : null;

  return <div className="flex flex-col gap-3">
    {error && <p role="alert" className="text-sm text-down">{error}</p>}
    {retryReview && <p className="text-sm text-muted">{T.retryHelp}</p>}
    {busy && <p role="status" className="text-sm">{pending ? T.checking : review ? T.working : S.feeChecking}</p>}
    {review ? <section aria-label={S.title} className="flex flex-col gap-2">
      <h2 ref={heading} tabIndex={-1} className="font-semibold">{S.title}</h2>
      <p className="text-sm text-muted">{S.intro}</p>
      <p className="text-sm">{S.markets(review.quote.ticker)}</p>
      <p className="text-xs text-muted">{S.laterMarkets}</p>
      <p className="text-sm">{S.perTrade(money(review.approval.scope.max_order_notional, review.quote.decimal), review.quote.ticker)}</p>
      <p className="text-sm">{windowHours !== null
        ? S.rolling(money(review.approval.scope.daily_notional, review.quote.decimal), review.quote.ticker, amountText(String(windowHours), 2))
        : S.rollingNoClock(money(review.approval.scope.daily_notional, review.quote.decimal), review.quote.ticker)}</p>
      <p className="text-sm">{windowHours !== null ? S.lifetime(amountText(String(windowHours * DEVICE_LIMITS.windows / 24), 1)) : S.lifetimeNoClock}</p>
      <p className="text-sm">{S.noSend}</p>
      <p className="text-sm text-muted">{S.risk}</p>
      {review.approval.mode === "sponsored" ? <p className="text-sm">{S.wePay}</p> : <>
        {review.fee !== null && <p className="text-sm">{S.walletPays(money(review.fee, native.decimals), native.symbol)}</p>}
        <p className="text-sm">{S.held(money(facts.deposit, native.decimals), native.symbol)}</p>
        <p className="text-xs text-muted">{S.twoAsks}</p>
      </>}
      <details className="text-xs text-muted">
        <summary className={target}>{T.details}</summary>
        <p>{S.marketList}: {marketNames(review.approval.scope.markets)}</p>
        <p>{T.endHeight}: {amountText(String(review.approval.scope.expires_at), 0)}</p>
        <p>{T.windowSize}: {amountText(String(facts.dailyWindow), 0)}</p>
      </details>
      <Button full className={target} onClick={confirm} disabled={busy || mismatch}>{pending ? T.check : S.confirm}</Button>
      {!pending && !mismatch && changeLimits}
    </section> : editing ? <>
      <h2 className="font-semibold">{T.title}</h2>
      <p className="text-sm text-muted">{T.walletControl}</p>
      <p className="text-xs text-muted">{T.risk} {T.revoke}</p>
      <p className="text-sm text-muted">{T.intro}</p>
      {!markets.length && <p role="status">{T.noMarkets}</p>}
      <label className="text-sm">{S.quoteLabel}<select ref={selector} className={inputClass} value={quoteId} disabled={busy} onChange={(e) => setQuoteId(e.target.value)}>
        {[...new Map(markets.map((m) => [m.quoteAsset.id, m.quoteAsset])).values()].map((a) => <option key={a.id} value={a.id}>{a.ticker}</option>)}
      </select></label>
      <label className="text-sm">{T.perOrder} ({chosen?.ticker})<input className={inputClass} inputMode="decimal" value={perOrder} disabled={busy} onChange={(e) => setPerOrder(e.target.value)} /></label>
      <label className="text-sm">{T.rolling} ({chosen?.ticker})<input className={inputClass} inputMode="decimal" value={rolling} disabled={busy} onChange={(e) => setRolling(e.target.value)} /></label>
      <p className="text-xs text-muted">{T.rollingHelp}</p>
      <fieldset className="flex flex-col gap-2 text-sm" disabled={busy}>
        <legend>{T.howToPay}</legend>
        {sponsorEnabled && facts.sponsorEligible ? <label className={`${target} flex items-center gap-2`}><input type="radio" name="setup-payer" checked={mode === "sponsored"} onChange={() => setMode("sponsored")} /> {T.sponsored}</label>
          : <p className="text-xs text-muted">{sponsorEnabled ? T.notEligible : T.sponsorOff}</p>}
        <label className={`${target} flex items-center gap-2`}><input type="radio" name="setup-payer" checked={mode === "direct"} onChange={() => setMode("direct")} /> {T.direct}</label>
      </fieldset>
      {feeFailed && <p role="alert" className="text-sm text-down">{T.feeFailed}</p>}
      <Button full className={target} onClick={prepareForm} disabled={busy || !chosen}>{T.review}</Button>
      <Button full className={target} variant="secondary" onClick={onBack} disabled={busy}>{T.back}</Button>
    </> : <section className="flex flex-col gap-3">
      <h2 className="font-semibold">{S.title}</h2>
      {planProblem && <p role="alert" className="text-sm text-down">{planProblem}</p>}
      {!planProblem && feeFailed && <>
        <p role="alert" className="text-sm text-down">{S.feeFailed}</p>
        <Button full className={target} onClick={() => { retryingFee.current = true; prepareDefaults(); }} disabled={busy}>{S.tryAgain}</Button>
      </>}
      {markets.length > 0 && changeLimits}
      <Button full className={target} variant="secondary" onClick={onBack} disabled={busy}>{T.back}</Button>
    </section>}
  </div>;
}
