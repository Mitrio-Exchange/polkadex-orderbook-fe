import { TransferResult, type TransferResultValue } from "@/components/wallet/TransferResult";
import { DepositRecovery } from "@/components/wallet/DepositRecovery";
import { DepositRecoveryFile } from "@/components/wallet/DepositRecoveryFile";
import { WalletRemainder } from "@/components/wallet/WalletRemainder";
import { useDepositRecovery } from "@orderbook/core/hooks/useDepositRecovery";
import { useLocalDepositLimit } from "@orderbook/core/hooks/useLocalDepositLimit";
import { textUnits, unitsText } from "@orderbook/core/utils/orderbookService/venue/units";
import { TRANSFER_PROGRESS as P } from "@/copy/transferProgress";
import { DEPOSIT_RECOVERY as R } from "@/copy/depositRecovery";
import { DepositMinimumError, type TransferOutcome, type TransferPhase } from "@/lib/wallet/transferProgress";
import { Fragment, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useOrderbookService } from "@orderbook/core/providers/public/orderbookServiceProvider/useOrderbookService";
import { useFunds, useDeposit, useWithdraw, useTransactionFee } from "@orderbook/core/hooks";
import { useNativeApi } from "@orderbook/core/providers/public/nativeApi";
import { existentialDepositText } from "@orderbook/core/utils/orderbookService/venue/chain";
import { useConnectWalletProvider } from "@orderbook/core/providers/user/connectWalletProvider";
import { RiInformationLine } from "@remixicon/react";
import { toast } from "sonner";

import { Card, Button, Input, Field, Segmented, Spinner } from "@/ui";
import { WALLET } from "@/lib/routes/wallet";
import { balanceText, exactCapacity } from "@/lib/wallet/exactCapacity";
import { walletRemainder } from "@/lib/wallet/walletRemainder";
import {
  directionCopy,
  parseDirection,
  sourceBalance,
  transferReadiness,
  type Direction,
} from "@/lib/wallet/transfer";
import { describeAmountProblem } from "@/lib/amount/amountInput";
import { quotedFeeText } from "@/lib/wallet/feeQuote";
import { depositExtrinsic } from "@/lib/wallet/depositExtrinsic";
import { UNKNOWN_FIGURE } from "@/lib/trading/tickerDisplay";
import { CHAIN } from "@/config/brand";
import { venueConfig, venueNative } from "@/config/venue";
import { FUNDS } from "@/copy/funds";
import { ADD_FUNDS as T } from "@/copy/addFunds";
import { MOVE_FUNDS as M } from "@/copy/moveFunds";
import { SEND_TO_WALLET as S } from "@/copy/sendToWallet";
import { TERMS } from "@/copy/terms";
import { HISTORY_TAB, historyLink } from "@/lib/routes/history";
import { DEVICE_ACCESS } from "@/copy/deviceAccess";
import { LOCAL_DEPOSIT_LIMIT as L } from "@/copy/localDepositLimit";
import { exactFundingAmount, fundingContext, fundingShortfall, type FundingDraft } from "@/lib/wallet/fundingDraft";
import { amountText } from "@/lib/trade/display";
import { sameAccount } from "@/venue/codec";

// Wallet, node and storage errors may include private details. Only show known copy.
function beforeTransferError(error: unknown, withdrawal: boolean): string {
  if (!withdrawal && error instanceof DepositMinimumError) return L.keep(error.minimum, error.ticker);
  const common = [R.noLocks, R.otherTab, P.changed, P.notReady];
  const remedies: readonly string[] = withdrawal
    ? [...common, S.pending, S.changed, S.readFailed, S.writeBefore, S.coinDetails, S.amountError, S.closedBefore, S.stoppedBefore]
    : [...common, R.readFailed, R.storage, R.blocked, R.changed, T.connect, T.halted, T.coinDetails, T.precise, T.noCoins,
      L.accountFrozen, L.assetFrozen, L.inactive, L.changed, L.failed];
  const message = error instanceof Error ? error.message : null;
  return remedies.find(text => text === message) ?? P.notSent;
}

// Only add wrap opportunities and visual spacing. Preserve the formatted
// string for selection and the amount input's accessible description.
function groupedAmount(value: string, unit: string, entered = false) {
  const [whole, fraction] = value.split(".");
  const parts = entered ? whole.split(/(?=(?:\d{3})+$)/)
    : whole.split(",").map((part, i, all) => i < all.length - 1 ? part + "," : part);
  if (fraction === "") parts[parts.length - 1] += ".";
  const integerGroups = parts.length;
  if (fraction) {
    // Keep the point with the first digits and avoid a lone final digit.
    for (let i = 0; i < fraction.length;) {
      const end = fraction.length - i === 4 ? i + 4 : i + 3;
      parts.push((i === 0 ? "." : "") + fraction.slice(i, end));
      i = end;
    }
  }
  parts[parts.length - 1] += " " + unit;
  return parts.map((part, i) => (
    <Fragment key={i}>
      {(i > integerGroups || (entered && i > 0 && i < integerGroups)) && <span aria-hidden="true" style={{ display: "inline", marginRight: "0.125em" }} />}
      {i > 0 && <wbr style={{ display: "inline" }} />}
      {part}
    </Fragment>
  ));
}

// The field owns the accessible value. Repeat only a clipped entry visually,
// using the typed digits even when a balance update has changed the limit.
function EnteredAmount({ id, amount, coin }: { id: string; amount: string; coin: string }) {
  const [clipped, setClipped] = useState(false);
  useLayoutEffect(() => {
    const field = document.getElementById(id);
    if (!field) return;
    const measure = () => setClipped(field.scrollWidth > field.clientWidth);
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(field);
    document.fonts?.addEventListener("loadingdone", measure);
    return () => {
      observer?.disconnect();
      document.fonts?.removeEventListener("loadingdone", measure);
    };
  }, [id, amount]);

  return clipped ? <div className="mt-1.5 text-sm" aria-hidden="true">
    <span className="block text-xs font-semibold text-muted">{M.entered}</span>
    <bdi data-entered-amount dir="ltr" className="block tabular-nums [overflow-wrap:anywhere]">{groupedAmount(amount, coin, true)}</bdi>
  </div> : null;
}

export function TransferForm({ draft, mainAddress, ignored, directionFocus, sendToWallet = false, onFundingBusy, onBroadcast, afterApplied }: {
  directionFocus?: { current: string | null };
  draft: FundingDraft | null; mainAddress: string; ignored?: boolean; sendToWallet?: boolean; onFundingBusy?: (busy: boolean) => void; afterApplied?: ReactNode; onBroadcast?: (hash: string) => void;
}) {
  const inTrade = !!onFundingBusy;
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const linkedAssets = params.getAll("asset");
  const fixedDirection = sendToWallet ? "to-funding" : inTrade ? "to-trading" : null;
  const direction = fixedDirection ?? parseDirection(params.get("direction"));
  const copy = directionCopy(direction);

  const { balances, assetsState, loading, walletBalanceState, tradingBalanceState } = useFunds();
  const { enable: retryCoins, isReading } = useOrderbookService();
  const coinField = useRef<HTMLSpanElement>(null);
  const readingCoins = isReading || assetsState === "loading" || (!assetsState && loading && !balances?.length);
  const failedCoins = assetsState === "failed";
  const { localTradingAccounts, selectedWallet } = useConnectWalletProvider() as {
    localTradingAccounts?: unknown[];
    selectedWallet?: unknown;
  };
  const deposit = useDeposit();
  const withdraw = useWithdraw(direction === "to-funding");
  const recovery = useDepositRecovery(mainAddress);
  const [fileReview, setFileReview] = useState(false);

  const rows = useMemo(
    () =>
      ((readingCoins || failedCoins ? [] : balances ?? []) as { asset?: { id: string; ticker: string; decimal?: number }; onChainBalance?: string; freeText?: string }[])
        .filter((b) => b?.asset)
        .map((b) => ({ id: b.asset!.id, ticker: b.asset!.ticker, decimals: b.asset!.decimal,
          funding: walletBalanceState === "ready" ? balanceText(b.onChainBalance) : null,
          trading: tradingBalanceState === "ready" ? balanceText(b.freeText) : null })),
    [balances, readingCoins, failedCoins, walletBalanceState, tradingBalanceState]
  );

  const [{ value: assetId, exact: exactAsset }, setAssetChoice] = useState({
    value: draft?.assetId ?? (linkedAssets.length === 1 ? linkedAssets[0] : ""), exact: !!draft,
  });
  const [amount, setAmount] = useState(direction === "to-trading" ? draft?.amount ?? "" : "");
  const [suggested, setSuggested] = useState(direction === "to-trading" && !!draft?.amount);
  const [sending, setSending] = useState(false);
  const submitting = useRef(false);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [phase, setPhase] = useState<TransferPhase>("preparing");
  const [result, setResult] = useState<TransferResultValue | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const withdrawal = direction === "to-funding";
  const byTicker = useMemo(() => {
    const matches = new Map<string, (typeof rows)[number] | null>();
    for (const item of rows) matches.set(item.ticker, matches.has(item.ticker) ? null : item);
    return matches;
  }, [rows]);
  const tickerMatch = !exactAsset && !/^(native|local:[0-9]+)$/.test(assetId) ? byTicker.get(assetId) : undefined;
  // Keep an unresolved ticker unselected even if a refresh leaves one
  // match. A direction switch remounts this form with the same link.
  const [rejectedTicker, setRejectedTicker] = useState(location.state?.rejectedTicker === assetId);
  const row = assetId
    ? rows.find(r => r.id === assetId) ?? (rejectedTicker ? undefined : tickerMatch ?? undefined)
    // An amount entered offline needs an explicit first choice.
    : linkedAssets.length || amount ? undefined : rows[0];
  const coinLabel = (coin: (typeof rows)[number]) =>
    byTicker.get(coin.ticker) === null ? S.namedCoin(coin.ticker, coin.id) : coin.ticker;
  const listNotice = readingCoins ? T.loadingCoin : failedCoins ? FUNDS.failedCoins : !rows.length ? T.emptyCoins : null;
  const placeholder = listNotice ?? (inTrade ? T.missingTradeCoin : T.pickCoin);
  const canRetryCoins = !readingCoins && (!rows.length || (inTrade && !row));
  const selectedId = row?.id;
  const balanceLabel = !withdrawal && selectedId === "native" ? FUNDS.unlocked : copy.from;
  // Bind a bookmark or default to the ID before a balance refresh can repoint the entered amount.
  useEffect(() => {
    if (selectedId && !exactAsset) setAssetChoice({ value: selectedId, exact: true });
    else if (!selectedId && !exactAsset && !listNotice && assetId) setRejectedTicker(true);
  }, [selectedId, exactAsset, listNotice, assetId]);
  const metadata = (balances as { asset?: { id?: string; decimal?: number } }[] | undefined)?.find((b) => b.asset?.id === row?.id)?.asset;
  const { api } = useNativeApi();
  const senderAddress = (selectedWallet as { address?: string } | undefined)?.address ?? "";
  const identity = JSON.stringify([mainAddress, senderAddress, venueConfig.ok ? venueConfig.config : null]);
  const liveIdentity = useRef(identity); liveIdentity.current = identity;
  const nativeRow = rows.find((r) => r.id === venueNative?.id);
  const nativeSymbol = venueNative?.symbol ?? "";
  const existential = venueNative ? existentialDepositText(api, venueNative.decimals) : null;
  const decimals = metadata?.decimal;
  const hasDecimals = typeof decimals === "number" && Number.isSafeInteger(decimals) && decimals >= 0 && decimals <= 38;
  const needsLocalLimit = direction === "to-trading" && !!row && row.id !== venueNative?.id;
  const localCheck = useLocalDepositLimit(mainAddress, row?.id ?? "", needsLocalLimit);
  const localLimit = needsLocalLimit && hasDecimals ? localCheck.limit : null;
  const localMax = localLimit ? unitsText(localLimit.max, decimals!) : null;
  const localMinimum = localLimit ? unitsText(localLimit.minimum, decimals!) : null;
  const available = needsLocalLimit ? localLimit ? unitsText(localLimit.balance, decimals!) : null
    : row ? sourceBalance(direction, { funding: row.funding, trading: row.trading }) : null;
  const exact = balanceText(amount);
  const quoteAmount = direction === "to-trading" && exact && exactFundingAmount(exact, decimals) ? exact : null;
  // Native Max prices the full balance before fee/reserve subtraction. Local
  // Max prices only the movable coins. Neither quote signs or submits anything.
  const quote = useTransactionFee({ sender: senderAddress, extrinsicFn: useMemo(() => () =>
    depositExtrinsic({ api: api as never, assetId: row?.id ?? "", amount: quoteAmount }),
  [api, row?.id, quoteAmount, decimals]) });
  const maxQuoteAmount = direction === "to-trading" ? needsLocalLimit ? localMax : available : null;
  const maxQuote = useTransactionFee({ sender: senderAddress, extrinsicFn: useMemo(() => () =>
    depositExtrinsic({ api: api as never, assetId: row?.id ?? "", amount: maxQuoteAmount }),
  [api, row?.id, maxQuoteAmount, decimals]) });
  const shownQuote = quoteAmount ? quote : maxQuote;
  const fee = direction === "to-funding" ? "0" : quotedFeeText(shownQuote);
  const capacityInput = { isNative: row?.id === venueNative?.id, source: needsLocalLimit ? localMax : available,
    native: nativeRow?.funding ?? null, reserve: existential, fromWallet: direction === "to-trading" };
  const capacity = row ? exactCapacity({ ...capacityInput, fee }) : null;
  const maxReady = withdrawal ? tradingBalanceState === "ready"
    : walletBalanceState === "ready" && nativeRow?.funding != null;
  const maxCapacity = row && maxReady ? exactCapacity({ ...capacityInput, fee: quotedFeeText(maxQuote) }) : null;
  const localReason = localLimit?.blocked === "minimum" ? L.keep(amountText(localMinimum, 38, "up"), row!.ticker)
    : localLimit?.blocked === "empty" ? T.noCoins : localLimit?.blocked ? L[localLimit.blocked] : null;
  const limitReason = localReason ?? (capacity?.blocked === "empty" ? T.noCoins
    : capacity?.blocked === "fee" ? T.feeNeeded(amountText(fee, 38, "up"), nativeSymbol)
    : capacity?.blocked === "reserve" ? T.reserveNeeded(amountText(existential, 38, "up"), nativeSymbol) : null);

  const hasTradingAccount = (localTradingAccounts ?? []).length > 0;
  const readiness = transferReadiness({
    direction,
    raw: amount,
    balances: { funding: direction === "to-trading" ? available : row?.funding ?? null, trading: row?.trading ?? null },
    assetSelected: !!row,
    hasTradingAccount,
  });

  // The funding wallet signs both legs: the deposit extrinsic, and the withdrawal request as the
  // main account (venue api.md §5.3). Without it the signature fails after the user has
  // committed, and just after a page load the wallet is still reconnecting - the funds proposal
  // lists exactly this class as "detect before the button".
  const missingFundingWallet = !senderAddress.trim();
  const wrongWallet = useMemo(() => {
    if (!senderAddress || senderAddress === mainAddress) return false;
    try { return !sameAccount(senderAddress, mainAddress); }
    catch { return true; } // Invalid addresses cannot authorize a different wallet.
  }, [senderAddress, mainAddress]);

  const amountProblem = describeAmountProblem(amount, {
    ticker: row?.ticker,
  });

  const busy = sending || deposit.loading || withdraw.loading;
  useLayoutEffect(() => {
    onFundingBusy?.(busy);
    return () => onFundingBusy?.(false);
  }, [busy, onFundingBusy]);
  const savedDeposit = direction === "to-trading" && (recovery.loading || recovery.failed || !!recovery.attempt);
  const unknownDetails = readiness.ok && !hasDecimals;
  const imprecise = readiness.ok && hasDecimals && !exactFundingAmount(readiness.text, decimals);
  const overCapacity = readiness.ok && capacity && capacity.max !== null &&
    fundingShortfall(readiness.text, capacity.max) !== null;
  const amountId = useId();
  // The retry button disappears while reading. Move focus before it unmounts.
  function focusAmountOnRetry(event: MouseEvent<HTMLButtonElement>) {
    if (event.detail === 0 && document.activeElement === event.currentTarget) {
      document.getElementById(amountId)?.focus();
    }
  }
  const stageId = useId();
  const outcomeRef = useRef<HTMLParagraphElement>(null), summaryRef = useRef<HTMLElement>(null);
  const followResult = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    if (busy || (!result && !failure)) return;
    const button = followResult.current;
    followResult.current = null;
    const target = summaryRef.current ?? outcomeRef.current;
    // A sheet takes the focus itself while the pressed button is off. Leave any other choice alone.
    if (button && (document.activeElement === button || document.activeElement?.contains(target))) target?.focus();
  }, [busy, result, failure]);
  const amountErrors = [
    amountProblem && amountId + "-format",
    imprecise && amountId + "-precision",
    overCapacity && row && amountId + "-capacity",
    !readiness.ok && readiness.reason && row && hasTradingAccount && amountId + "-limit",
  ].filter(Boolean);
  const amountDescription = [row && amountId + "-balance", ...amountErrors].filter(Boolean).join(" ");
  const remainder = !busy && direction === "to-trading" && quoteAmount && readiness.ok && venueNative &&
    !wrongWallet && !missingFundingWallet && !overCapacity && !capacity?.blocked && (!needsLocalLimit || !!localLimit)
    ? walletRemainder({ isNative: row?.id === venueNative.id, amount: quoteAmount, decimals,
      balance: walletBalanceState === "ready" ? available : null,
      nativeBalance: walletBalanceState === "ready" ? nativeRow?.funding : null,
      nativeDecimals: venueNative.decimals, fee: quotedFeeText(quote) }) : null;
  const savedSends = withdrawal ? withdraw.attempts : undefined;
  const savedId = useId();
  function focusCoin() {
    const picker = coinField.current?.querySelector("select");
    (picker?.disabled ? coinField.current : picker)?.focus();
  }
  const [retryFocused, setRetryFocused] = useState(false);
  const readFailed = withdraw.readFailed || failure === S.readFailed;
  const showRetry = withdrawal && (readFailed || (retryFocused && withdraw.reading));
  useLayoutEffect(() => {
    if (!retryFocused || showRetry) return;
    setRetryFocused(false);
    if (withdrawal && document.activeElement === document.body) {
      if (savedSends?.length) document.getElementById(savedId + "-records")?.focus();
      else focusCoin();
    }
  }, [retryFocused, showRetry, withdrawal, savedId, savedSends]);

  const samePending = !!row && hasDecimals && savedSends?.some(a => a.state === "pending" && a.asset === row.id &&
    textUnits(amount, decimals)?.toString() === a.amount);
  // Another amount of a coin whose earlier send has no clear reply goes out only after the user checked.
  const unclearNumbers = withdrawal && row
    ? (savedSends ?? []).filter(a => a.state === "pending" && a.asset === row.id).map(a => a.nonce) : [];
  const unclearSend = unclearNumbers.length > 0;
  const unclearKey = unclearNumbers.join();
  const [unclear, setUnclear] = useState({ asked: false, checked: false });
  // A tick is about the sends that were on the screen, in this wallet.
  useEffect(() => { setUnclear({ asked: false, checked: false }); }, [selectedId, identity, unclearKey]);
  const [reset, setReset] = useState<"idle" | "checked" | "busy" | "failed" | "done">("idle");
  useEffect(() => { if (readFailed) setReset(now => now === "done" ? "idle" : now); else setReset(now => now === "done" ? now : "idle"); }, [readFailed]);
  const sendHeld = withdrawal && (readFailed || withdraw.reading || samePending);
  const canSubmit = !sendHeld && !savedDeposit && !(direction === "to-trading" && (fileReview || recovery.busy)) && !busy && readiness.ok && !!row && !missingFundingWallet && !wrongWallet && !unknownDetails && !imprecise &&
    !capacity?.blocked && !overCapacity && (!needsLocalLimit || !!localLimit) && !(direction === "to-trading" && quote.loading);

  const directions = useRef<HTMLFieldSetElement>(null);
  const waitingForCheck = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!directionFocus) return;
    const requested = directionFocus.current ?? waitingForCheck.current;
    directionFocus.current = null;
    const key = identity + ":" + direction;
    waitingForCheck.current = null;
    if (requested !== key || fixedDirection || document.activeElement !== document.body) return;
    if (direction === "to-trading" && recovery.loading) {
      waitingForCheck.current = key;
      return;
    }
    // A saved deposit or a failed read replaces the direction buttons with a status.
    const selected = directions.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]');
    (selected ?? outcomeRef.current)?.focus();
  }, [directionFocus, identity, direction, fixedDirection, recovery.loading]);

  const setDirection = (d: Direction) => {
    if (submitting.current || busy) return;
    // Direction lives in the URL so the form is linkable and the back button
    // works, per the routes decision.
    const next = new URLSearchParams(params);
    next.set("direction", d);
    if (selectedId || assetId) next.set("asset", selectedId ?? assetId);
    if (directionFocus && directions.current?.contains(document.activeElement)) {
      directionFocus.current = identity + ":" + d;
    }
    setParams(next, { replace: true, state: rejectedTicker && !exactAsset ? { rejectedTicker: assetId } : null });
    setAmount("");
    setSuggested(false);
  };

  // A result and its late callbacks belong to the wallet/page that submitted it.
  const submit = async (button: HTMLButtonElement) => {
    if (submitting.current || !canSubmit || !readiness.ok || !row) return;
    if (unclearSend && !unclear.checked) { setUnclear({ asked: true, checked: false }); return; }
    followResult.current = document.activeElement === button ? button : null;
    const canSend = () => mounted.current && liveIdentity.current === identity;
    const config = venueConfig.ok ? venueConfig.config : null;
    const context = fundingContext(mainAddress, config);
    let submitted = false;
    const controls = { canSend, onProgress: (next: TransferPhase) => {
      submitted = next === "network" || next === "request";
      if (canSend()) setPhase(next);
    } };
    let reference: string | undefined;
    const remember = (hash: string) => {
      if (hash !== reference && canSend()) { reference = hash; onBroadcast?.(hash); }
    };
    submitting.current = true; setSending(true); setPhase("preparing"); setFailure(null);
    try {
      const outcome: TransferOutcome = direction === "to-trading"
        ? await deposit.mutateAsync({ asset: { id: row.id }, amount: readiness.text, account: selectedWallet as never, ...controls, onBroadcast: remember })
        : await withdraw.mutateAsync({ asset: row.id, amount: readiness.text, checked: unclearNumbers, ...controls });
      if (!canSend()) return;
      // An absent receipt is never an optimistic success, including older adapters.
      const observed = outcome ?? { state: "unknown" as const };
      if (direction === "to-trading" && "hash" in observed && observed.hash) remember(observed.hash);
      setResult({ outcome: observed, amount: readiness.text, ticker: row.ticker,
        context: context && config ? { ...context, gatewayUrl: config.gatewayUrl } : null });
      if (observed.state === "finalized" || observed.state === "requested") {
        setAmount(""); setSuggested(false);
      }
    } catch (e) {
      if (canSend()) {
        if (submitted || reference) {
          setResult({ outcome: { state: "unknown", hash: reference }, amount: readiness.text, ticker: row.ticker,
            context: context && config ? { ...context, gatewayUrl: config.gatewayUrl } : null });
          return;
        }
        const message = beforeTransferError(e, withdrawal);
        setFailure(message);
        toast.error(message);
      }
    } finally {
      submitting.current = false;
      if (canSend()) { setSending(false); setUnclear({ asked: false, checked: false }); }
    }
  };

  if (!busy && savedDeposit) {
    const saved = recovery.attempt;
    const sameSend = !!result && !!saved && "hash" in result.outcome && result.outcome.hash === saved.hash;
    const sameReceipt = sameSend && saved.outcome.state === "finalized" && saved.assetId === draft?.assetId &&
      textUnits(result.amount, saved.decimals)?.toString() === saved.units &&
      (result.outcome.state === "unknown" || (result.outcome.state === "finalized" &&
        result.outcome.ingressNonce === saved.outcome.ingressNonce && result.outcome.blockHash === saved.outcome.blockHash));
    const details = <DepositRecovery outcomeRef={outcomeRef} recovery={recovery} afterApplied={sameReceipt ? afterApplied : undefined}
      onDone={() => { setResult(null); setFailure(null); }} />;
    // Inside a trade a transfer that is not known to be through is one line. It opens when a check finds it.
    if (inTrade && saved && (!sameSend || result.outcome.state === "unknown")) {
      return <details open={sameSend && saved.outcome.state !== "unknown"}><summary ref={summaryRef} tabIndex={0} className="cursor-pointer font-semibold min-h-[44px] py-3">
        {saved.outcome.state === "unknown" ? R.pending : R.title}
      </summary>{details}</details>;
    }
    return details;
  }
  if (result) return <TransferResult outcomeRef={outcomeRef} scope={withdrawal ? <p className="text-xs text-muted">{S.savedHere}</p> : inTrade && "hash" in result.outcome && result.outcome.hash
    ? <p className="text-xs text-muted">{P.afterReload}</p> : undefined} afterApplied={afterApplied} result={result} back={() => { setResult(null); setFailure(null); }}
    tab={direction === "to-funding" ? HISTORY_TAB.withdrawals : HISTORY_TAB.deposits} />;

  return (
    <Card className="p-5 max-sm:!px-[12px] flex flex-col gap-4 [overflow-wrap:anywhere]">
      {direction === "to-trading" && <DepositRecoveryFile recovery={recovery} disabled={busy} onReviewChange={setFileReview} />}
      {withdrawal && reset === "done" && !readFailed && <p role="status" className="text-sm">{S.resetDone}</p>}
      {showRetry && <div>
        <p ref={outcomeRef} tabIndex={-1} role="alert" id={savedId}>{S.readFailed}</p>
        <Button variant="secondary" className="min-h-[44px] max-w-full" aria-describedby={savedId}
          onFocus={() => setRetryFocused(true)} onBlur={() => setRetryFocused(false)}
          aria-disabled={withdraw.reading} onClick={async () => {
            if (!withdraw.reading && await withdraw.retrySaved() && failure === S.readFailed) setFailure(null);
          }}>
          {S.retryRead}
        </Button>
        {readFailed && <details className="mt-2">
          <summary className="cursor-pointer min-h-[44px] py-3 text-sm">{S.resetTitle}</summary>
          <p className="text-sm">{S.resetHelp}</p>
          <label className="flex items-center gap-2 min-h-[44px] text-sm">
            <input type="checkbox" checked={reset === "checked" || reset === "busy"} disabled={reset === "busy"}
              onChange={event => setReset(event.target.checked ? "checked" : "idle")} />{S.resetChecked}
          </label>
          <Button variant="secondary" className="min-h-[44px]" disabled={reset !== "checked"} onClick={async () => {
            setReset("busy");
            try {
              await withdraw.resetSaved();
              if (!mounted.current) return;
              setFailure(null); setReset("done");
              focusCoin();
            } catch (error) {
              if (!mounted.current) return;
              // Another tab may have made the list readable. Read it again rather than blame storage.
              if (error instanceof Error && error.message === S.changed && await withdraw.retrySaved()) setFailure(null);
              else setReset("failed");
            }
          }}>{S.reset}</Button>
          {reset === "failed" && <p role="alert" className="text-sm">{S.resetFailed}</p>}
        </details>}
      </div>}
      {!fixedDirection && <fieldset ref={directions} disabled={busy} className="contents">
        <Segmented
          besidePrimary
          className="flex-wrap [&>button]:basis-[8rem] [&>button]:px-[8px] [&>button]:py-[10px]
            [&>button]:text-[0.8125rem] [&>button]:leading-snug [&>button]:text-balance
            [&>button[aria-pressed=true]]:underline [&>button]:underline-offset-[0.12em]
            [&>button]:scroll-mb-[calc(40dvh+5px)] md:[&>button]:scroll-mb-[5px]
            md:[&>button]:scroll-mt-[min(60dvh,calc(6rem+5px))]"
          value={direction}
          onChange={(v) => setDirection(v as Direction)}
          items={[
            { value: "to-trading", label: M.toTrading },
            { value: "to-funding", label: M.toWallet },
          ]}
        />
      </fieldset>}
      {ignored && <p role="status" className="text-sm text-muted">{T.ignored}</p>}
      {suggested && <p className="text-sm text-muted">{T.check} {T.notTrade}</p>}

      {sendToWallet ? <div className="text-sm">
        <span>{S.destination}</span>
        <span className="block break-all font-mono">{mainAddress}</span>
      </div> : <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <dt className="text-muted">{M.from}</dt>
          <dd className="font-semibold">{copy.from}</dd>
        </div>
        <div className="flex flex-wrap items-baseline gap-x-2">
          <dt className="text-muted">{M.to}</dt>
          <dd className="font-semibold">{copy.to}</dd>
        </div>
      </dl>}

      <Field label={M.coin}>
        {/* Size the native picker to its full, wrapping value, including the ID for a shared ticker. */}
        <span ref={coinField} tabIndex={-1} aria-live="polite" aria-atomic="true"
          className="relative flex min-h-[46px] items-center justify-between gap-[8px] rounded-xl border border-muted bg-surface-2 px-[12px] py-3 text-sm font-semibold text-text focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-current focus-within:shadow-[0_0_0_4px_var(--focus)]">
          <span aria-hidden="true" className="min-w-0 whitespace-normal [overflow-wrap:anywhere]">
            {row ? coinLabel(row) : placeholder}
          </span>
          {!busy && !inTrade && !listNotice && <span aria-hidden="true" className="mb-1 h-2 w-2 shrink-0 rotate-45 border-b-2 border-r-2 border-current" />}
          <select id={savedId + "-coin"} disabled={busy || inTrade || !!listNotice} value={selectedId ?? ""}
            className="absolute inset-0 h-full w-full min-w-0 cursor-pointer opacity-0 disabled:cursor-default [color-scheme:dark] [[data-theme=light]_&]:[color-scheme:light]"
            onChange={(e) => {
              setAssetChoice({ value: e.target.value, exact: true });
              if (assetId) setAmount("");
              setSuggested(false);
            }}>
            {!row && <option value="">{placeholder}</option>}
            {rows.map(r => <option key={r.id} value={r.id}>{coinLabel(r)}</option>)}
          </select>
        </span>
      </Field>
      {canRetryCoins && (
        <Button variant="secondary" className="min-h-[44px] !px-[12px]" disabled={busy} onClick={event => {
          // The retry disappears during the read. Tab from here to the recovered picker.
          if (event.detail === 0) coinField.current?.focus();
          void retryCoins();
        }}>{T.retryCoins}</Button>
      )}
      {!listNotice && !inTrade && !row && (
        <p role="alert" className="text-xs text-failure">
          {tickerMatch === null ? S.sharedName : !assetId || tickerMatch ? M.chooseCoin : T.chooseCoin}
        </p>
      )}

      {/*
        Said at the input, not at the confirmation. 5.11's second rule: the form
        knows everything needed to say "you cannot move anything" before the
        user types, and failing later turns a hint into a dead end.
      */}
      {limitReason && (
        <p role="alert" className="text-xs text-failure">
          {limitReason}
        </p>
      )}
      {needsLocalLimit && !localLimit && <p id={amountId + "-local"} role="status" className="text-xs text-muted">
        {!hasDecimals ? T.coinDetails : localCheck.loading ? L.checking : L.failed}
      </p>}
      {needsLocalLimit && localCheck.failed && !localCheck.loading &&
        <Button variant="secondary" className="min-h-[44px]" aria-describedby={amountId + "-local"}
          disabled={busy || !localCheck.canRefresh} onClick={event => {
            focusAmountOnRetry(event);
            void localCheck.refresh();
          }}>{L.retry}</Button>}
      {localLimit && !localLimit.blocked && row && <p className="text-xs text-muted">
        {L.keep(amountText(localMinimum, 38, "up"), row.ticker)}
      </p>}

      <div className="mb-3.5">
        <label htmlFor={amountId} className="block text-xs font-semibold text-muted mb-1.5">{M.amount}</label>
        <div className="flex flex-wrap gap-2">
          <Input
            id={amountId}
            aria-invalid={amountErrors.length > 0 || undefined}
            aria-describedby={amountDescription || undefined}
            disabled={busy || (!row && (!!assetId || linkedAssets.length > 0))}
            inputMode="decimal"
            value={amount}
            onChange={(e) => { setAmount(e.target.value); setSuggested(false); }}
            placeholder="0.00"
            className="flex-[1_1_10rem] min-w-0"
          />
          {/*
            Max fills the CAPACITY, not the balance. Filling the raw balance
            would produce an amount the form then rejects, which reads as the
            app arguing with itself.
          */}
          {row && (
            <Button
              variant="secondary"
              onClick={() => {
                if (maxCapacity?.max !== null && maxCapacity?.max !== undefined) {
                  setAmount(maxCapacity.max);
                  setSuggested(false);
                }
              }}
              disabled={busy || !hasDecimals || !maxCapacity || maxCapacity.blocked !== null || maxCapacity.max === null}
            >
              {M.max}
            </Button>
          )}
        </div>
        {row && exact && exactFundingAmount(exact, decimals) &&
          <EnteredAmount id={amountId} amount={amount} coin={coinLabel(row)} />}
        {row && <span id={amountId + "-balance"} className="block text-xs text-muted mt-1.5">
          {balanceLabel}: {groupedAmount(available === null ? UNKNOWN_FIGURE : amountText(available, 38, "down"), row.ticker)}
        </span>}
      </div>
      {amountProblem && (
        <p id={amountId + "-format"} role="alert" className="text-xs text-failure -mt-2">
          {amountProblem}
        </p>
      )}
      {imprecise && <p id={amountId + "-precision"} role="alert" className="text-xs text-failure">{T.precise}</p>}
      {unknownDetails && !needsLocalLimit && <p role="alert" className="text-xs text-failure">{T.coinDetails}</p>}
      {overCapacity && capacity && capacity.max !== null && row && <p id={amountId + "-capacity"} role="alert" className="text-xs text-failure">
        {(needsLocalLimit ? L.tooMuch : T.tooMuch)(amountText(capacity.max, 38, "down"), row.ticker)}
      </p>}
      {wrongWallet && <p role="alert" className="text-xs text-failure">{T.walletChanged}</p>}

      {row && available === null && !needsLocalLimit && <p role="status" className="text-xs text-muted">{T.balanceUnknown}</p>}
      {direction === "to-trading" && row && !limitReason && (
        <p id={amountId + "-fee"} role="status" className="text-xs text-muted">
          {shownQuote.loading ? T.feePending : fee === null ? T.feeUnknown
            : T.feeEstimate(amountText(fee, 38, "up"), nativeSymbol)}
        </p>
      )}
      {direction === "to-trading" && row?.id === venueNative?.id && existential === null &&
        <p role="status" className="text-xs text-muted">{T.reserveUnknown}</p>}
      {direction === "to-trading" && row && shownQuote.canRetry && !limitReason &&
        <Button variant="secondary" className="min-h-[44px]" aria-describedby={amountId + "-fee"}
          disabled={busy} onClick={event => {
            focusAmountOnRetry(event);
            void shownQuote.refresh();
            if (quoteAmount && maxQuote.canRetry) void maxQuote.refresh();
          }}>{T.retryFee}</Button>}

      {remainder && row && <WalletRemainder estimate={remainder} coin={row.ticker} nativeCoin={nativeSymbol}
        isNative={row.id === venueNative?.id} walletState={walletBalanceState} />}

      {/* A precondition the amount field cannot express, named before the
          button rather than after the signature. */}
      {row && !readiness.ok && readiness.reason && (
        <p id={amountId + "-limit"} role="alert" className="text-xs text-muted">{readiness.reason}</p>
      )}
      {/* Where the setup actually is (review 2026-11-18, 3.1 C6), shown with
          the sentence that asks for it and never on its own. */}
      {!readiness.ok && readiness.reason === T.needsDevice && (
        <Link to={WALLET.accounts} className="flex items-center min-h-[44px] text-xs text-text underline trade-focus font-semibold">{DEVICE_ACCESS.setup}</Link>
      )}

      {missingFundingWallet && (
        <p className="text-xs text-muted">{M.walletFirst}</p>
      )}

      {/* What follows a send, said before the wallet opens (review of sprint 2): the
          network sends the coins (ruling 74), and collecting by hand, with its fee, is
          the fallback. */}
      {direction === "to-funding" && <p role="note" className="text-xs text-muted">{S.collect}</p>}
      {direction === "to-funding" && <p role="note" className="text-xs text-muted">
        {S.collectFallback}{" "}
        {sendToWallet && <Link to={historyLink(HISTORY_TAB.withdrawals)} className="flex items-center min-h-[44px] mt-1 text-text underline trade-focus font-semibold">{TERMS.history}</Link>}
      </p>}
      {unclearSend && unclear.asked && <div>
        <p role="alert" id={amountId + "-unclear"} className="text-sm">{S.checkFirst}</p>
        <label className="flex items-center gap-2 min-h-[44px] text-sm">
          <input type="checkbox" checked={unclear.checked} disabled={busy} aria-describedby={amountId + "-unclear"}
            onChange={event => setUnclear({ asked: true, checked: event.target.checked })} />{S.checkedFirst}
        </label>
      </div>}
      {failure && !showRetry && <p ref={outcomeRef} tabIndex={-1} role="alert" className="text-xs text-failure">{failure}</p>}
      <p id={stageId} role="status" className={busy ? "text-sm" : "sr-only"}>{busy ? P[phase] : null}</p>
      {direction === "to-trading" && fileReview && <p role="status" className="text-sm">{R.filePause}</p>}

      <Button
        full
        size="lg"
        className="min-h-[44px] max-sm:!px-[8px] scroll-mt-[5px] scroll-mb-[calc(40dvh+5px)] md:scroll-mb-[5px] md:scroll-mt-[min(40dvh,calc(6rem+5px))]"
        aria-busy={busy}
        aria-label={copy.action}
        aria-describedby={busy ? stageId : undefined}
        onClick={event => { void submit(event.currentTarget); }}
        disabled={!canSubmit}
      >
        {busy ? <Spinner className="w-4 h-4" /> : copy.action}
      </Button>

      <div className="flex gap-2 text-xs text-muted border-t border-border pt-3">
        <RiInformationLine className="w-4 h-4 shrink-0 text-info" />
        <span>
          {/* The sentence that stops someone thinking this is an exit. */}
          {sendToWallet ? S.order : M.sameNetwork(CHAIN.name)}{" "}
          <Link to={WALLET.bridge} state={suggested && draft && draft.assetId === row?.id ? { addFunds: draft } : undefined} className="flex items-center min-h-[44px] mt-1 text-text underline trade-focus font-semibold">
            {M.otherNetwork}
          </Link>
        </span>
      </div>
      {!!savedSends?.length && !readFailed && <section id={savedId + "-records"} tabIndex={-1} aria-label={S.saved} className="grid gap-2">
        <h2 className="font-semibold">{S.saved}</h2>
        <ul className="grid gap-2">{savedSends.slice().reverse().map(a => <li key={a.nonce}>
          <p>{unitsText(a.amount, a.decimals)} {S.namedCoin(a.ticker, a.asset)}</p>
          <p>{S.requestNumber(a.nonce)}</p>
          {a.seq !== null && <p>{S.exchangeRecord(a.seq)}</p>}
          <p>{a.state === "requested" ? S.received : a.state === "pending" ? S.pending
            : a.why === "closed" ? S.closed : a.why === "number" ? S.oldNumber : S.refused}</p>
        </li>)}</ul>
        <Link to={historyLink(HISTORY_TAB.withdrawals)} className="inline-flex items-center min-h-[44px] text-text underline trade-focus">{P.activity}</Link>
      </section>}
    </Card>
  );
}
