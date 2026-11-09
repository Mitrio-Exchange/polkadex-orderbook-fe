import { useRef, useState } from "react";
import type { Market } from "@orderbook/core/utils/orderbookService/types";
import type { DeviceApproval, DeviceSetupFacts } from "@orderbook/core/utils/orderbookService/venue/deviceRegistration";
import { amountText } from "@/lib/trade/display";
import { buildDeviceScope, deviceAmountText, DEVICE_LIMITS } from "@/lib/account/deviceScope";
import { DEVICE_SETUP as T } from "@/copy/deviceSetup";
import { Button } from "@/ui";
import { SetupRetry } from "@/lib/account/setupOutcome";
import { unitsText } from "@orderbook/core/utils/orderbookService/venue/units";

type Review = { approval: DeviceApproval; market: Market; fee: string | null };
export type DeviceSetupProps = {
  markets: Market[]; facts: DeviceSetupFacts; sponsorEnabled: boolean;
  native: { symbol: string; decimals: number };
  onConfirm: (approval: DeviceApproval) => Promise<void>;
  onEstimate: (approval: DeviceApproval) => Promise<string>;
  onBack: () => void;
  resume?: DeviceApproval;
};

export function DeviceSetup({ markets, facts, sponsorEnabled, native, onConfirm, onEstimate, onBack, resume }: DeviceSetupProps) {
  const [marketId, setMarketId] = useState(markets[0]?.id ?? "");
  const [perOrder, setPerOrder] = useState<string>(DEVICE_LIMITS.perOrder);
  const [rolling, setRolling] = useState<string>(DEVICE_LIMITS.rolling);
  const [mode, setMode] = useState<DeviceApproval["mode"]>(sponsorEnabled && facts.sponsorEligible ? "sponsored" : "direct");
  const [review, setReview] = useState<Review | null>(() => {
    const previousMarket = markets.find((m) => m.id.replace("-", "_") === resume?.scope.markets[0]);
    return resume && previousMarket ? { approval: resume, market: previousMarket, fee: null } : null;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(resume ? T.pending : null);
  const [pending, setPending] = useState(!!resume);
  const [mismatch, setMismatch] = useState(false);
  const [retryReview, setRetryReview] = useState(false);
  const inFlight = useRef(false);
  const market = markets.find((m) => m.id === marketId);
  const money = (raw: bigint | string | null | undefined, decimals: number) => deviceAmountText(raw ?? "0", decimals);
  const windowHours = facts.blockTimeMs ? facts.dailyWindow * facts.blockTimeMs / 3_600_000 : null;
  const inputClass = "w-full rounded-lg border border-border bg-surface-2 p-2 text-sm";

  const prepare = async () => {
    if (!market || inFlight.current) return;
    setError(null);
    let approval: DeviceApproval;
    try {
      approval = { mode, scope: buildDeviceScope({ market: market.id, quoteDecimals: market.quoteAsset.decimal,
        perOrder, rolling, block: facts.block, dailyWindow: facts.dailyWindow }) };
    } catch { setError(T.invalid); return; }
    inFlight.current = true;
    setBusy(true);
    try {
      const fee = mode === "direct" ? await onEstimate(approval) : null;
      setReview({ approval, market, fee });
    } catch { setError(T.feeFailed); }
    finally { inFlight.current = false; setBusy(false); }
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
        setRetryReview(true);
        setMarketId(review.market.id);
        setMode(review.approval.mode);
        setPerOrder(unitsText(review.approval.scope.max_order_notional!, review.market.quoteAsset.decimal));
        setRolling(unitsText(review.approval.scope.daily_notional!, review.market.quoteAsset.decimal));
        setError(T.errors[e.reason as keyof typeof T.errors]);
        return;
      }
      const failure = e as { kind?: string; reason?: string } | null;
      const name = failure?.reason ?? failure?.kind ?? "unknown";
      const localHelp = { setup_storage: T.storage, setup_other_tab: T.otherTab, setup_no_locks: T.noLocks };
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

  return <div className="flex flex-col gap-3">
    <h2 className="font-semibold">{T.title}</h2>
    <p className="text-sm text-muted">{T.walletControl}</p>
    <p className="text-xs text-muted">{T.risk} {T.revoke}</p>
    {error && <p role="alert" className="text-sm text-down">{error}</p>}
    {retryReview && <p className="text-sm text-muted">{T.retryHelp}</p>}
    {busy && <p role="status" className="text-sm">{pending ? T.checking : review ? T.working : T.loading}</p>}
    {review ? <section aria-label={T.reviewTitle} className="flex flex-col gap-3">
      <h3 className="font-semibold">{T.reviewTitle}</h3>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <dt>{T.pair}</dt><dd>{review.market.name}</dd>
        <dt>{T.perOrder}</dt><dd>{money(review.approval.scope.max_order_notional, review.market.quoteAsset.decimal)} {review.market.quoteAsset.ticker}</dd>
        <dt>{T.rolling}</dt><dd>{money(review.approval.scope.daily_notional, review.market.quoteAsset.decimal)} {review.market.quoteAsset.ticker}</dd>
        <dt>{T.howToPay}</dt><dd>{review.approval.mode === "sponsored" ? T.sponsored : T.direct}</dd>
        {review.fee !== null && <>
          <dt>{T.fee}</dt><dd>{money(review.fee, native.decimals)} {native.symbol}</dd>
          <dt>{T.held}</dt><dd>{money(facts.deposit, native.decimals)} {native.symbol}</dd>
        </>}
      </dl>
      <p className="text-xs text-muted">{T.rollingHelp} {T.window}</p>
      {windowHours !== null && <p className="text-xs text-muted">{T.windowTime(amountText(String(windowHours), 2))}</p>}
      <p className="text-sm">{windowHours !== null ? T.lifetime(amountText(String(windowHours * DEVICE_LIMITS.windows / 24), 1)) : T.unknownTime}</p>
      <details className="text-xs text-muted">
        <summary>{T.details}</summary>
        <p>{T.endHeight}: {amountText(String(review.approval.scope.expires_at), 0)}</p>
        <p>{T.windowSize}: {amountText(String(facts.dailyWindow), 0)}</p>
      </details>
      <p className="text-xs text-muted">{review.approval.mode === "sponsored" ? T.sponsorHelp : `${T.directHelp} ${T.signatures} ${T.feeHelp}`}</p>
      <Button full onClick={confirm} disabled={busy || mismatch}>{pending ? T.check : T.confirm}</Button>
      {!pending && !mismatch && <Button full variant="secondary" disabled={busy} onClick={() => { setReview(null); setError(null); }}>{T.edit}</Button>}
    </section> : <>
      <p className="text-sm text-muted">{T.intro}</p>
      {!markets.length && <p role="status">{T.noMarkets}</p>}
      <label className="text-sm">{T.pair}<select className={inputClass} value={marketId} disabled={busy} onChange={(e) => setMarketId(e.target.value)}>
        {markets.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select></label>
      <label className="text-sm">{T.perOrder} ({market?.quoteAsset.ticker})<input className={inputClass} inputMode="decimal" value={perOrder} disabled={busy} onChange={(e) => setPerOrder(e.target.value)} /></label>
      <label className="text-sm">{T.rolling} ({market?.quoteAsset.ticker})<input className={inputClass} inputMode="decimal" value={rolling} disabled={busy} onChange={(e) => setRolling(e.target.value)} /></label>
      <p className="text-xs text-muted">{T.rollingHelp}</p>
      <fieldset className="flex flex-col gap-2 text-sm" disabled={busy}>
        <legend>{T.howToPay}</legend>
        {sponsorEnabled && facts.sponsorEligible ? <label><input type="radio" name="setup-payer" checked={mode === "sponsored"} onChange={() => setMode("sponsored")} /> {T.sponsored}</label>
          : <p className="text-xs text-muted">{sponsorEnabled ? T.notEligible : T.sponsorOff}</p>}
        <label><input type="radio" name="setup-payer" checked={mode === "direct"} onChange={() => setMode("direct")} /> {T.direct}</label>
      </fieldset>
      <Button full onClick={prepare} disabled={busy || !market}>{T.review}</Button>
      <Button full variant="secondary" onClick={onBack} disabled={busy}>{T.back}</Button>
    </>}
  </div>;
}
