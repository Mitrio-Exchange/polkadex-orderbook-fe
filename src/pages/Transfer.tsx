import { TransferResult, type TransferResultValue } from "@/components/wallet/TransferResult";
import { DepositRecovery } from "@/components/wallet/DepositRecovery";
import { DepositRecoveryFile } from "@/components/wallet/DepositRecoveryFile";
import { WalletRemainder } from "@/components/wallet/WalletRemainder";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import { useDepositRecovery } from "@orderbook/core/hooks/useDepositRecovery";
import { useLocalDepositLimit } from "@orderbook/core/hooks/useLocalDepositLimit";
import { unitsText } from "@orderbook/core/utils/orderbookService/venue/units";
import { TRANSFER_PROGRESS as P } from "@/copy/transferProgress";
import { DEPOSIT_RECOVERY as R } from "@/copy/depositRecovery";
import type { TransferOutcome, TransferPhase } from "@/lib/wallet/transferProgress";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useProfile } from "@orderbook/core/providers/user/profile";
import { useFunds, useDeposit, useWithdraw, useTransactionFee } from "@orderbook/core/hooks";
import { useNativeApi } from "@orderbook/core/providers/public/nativeApi";
import { existentialDepositText } from "@orderbook/core/utils/orderbookService/venue/chain";
import { useConnectWalletProvider } from "@orderbook/core/providers/user/connectWalletProvider";
import { RiArrowLeftRightLine, RiInformationLine } from "@remixicon/react";
import { toast } from "sonner";

import { Page, PageTitle, ConnectGate } from "./_shared";
import { Card, Button, Input, Field, Select, Segmented, Spinner } from "@/ui";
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
import { ADD_FUNDS as T } from "@/copy/addFunds";
import { MOVE_FUNDS as M } from "@/copy/moveFunds";
import { SEND_TO_WALLET as S } from "@/copy/sendToWallet";
import { HISTORY_TAB } from "@/lib/routes/history";
import { DEVICE_ACCESS } from "@/copy/deviceAccess";
import { LOCAL_DEPOSIT_LIMIT as L } from "@/copy/localDepositLimit";
import { exactFundingAmount, fundingContext, fundingShortfall, readFundingDraft, type FundingDraft } from "@/lib/wallet/fundingDraft";
import { amountText } from "@/lib/trade/display";
import { sameAccount } from "@/venue/codec";

/**
 * Move coins between the wallet and the exchange: Add funds one way, Send to
 * wallet the other. The page takes its title from the direction (story A2);
 * the code below still says funding and trading.
 *
 * WHAT THIS REPLACES
 * A stub whose copy said "Deposits now land directly in your tradable balance -
 * you no longer need a separate transfer step before trading", with two buttons
 * pointing at Deposit and Withdraw. Every part of that was wrong: the step is
 * required, and the two screens it pointed at ARE this step under names that
 * mean something else entirely to an exchange user.
 *
 * `ocex.deposit` moves funding -> trading. `useWithdraw` moves trading ->
 * funding. Neither puts money into or takes money out of Polkadex; only the
 * bridge does that.
 */
export function Transfer() {
  const location = useLocation();
  const { selectedAddresses: { mainAddress } } = useProfile();
  const context = fundingContext(mainAddress, venueConfig.ok ? venueConfig.config : null);
  const draft = readFundingDraft(location.state, context);
  const [params] = useSearchParams();
  const adding = parseDirection(params.get("direction")) === "to-trading";
  return (
    <Page className="max-w-lg">
      <PageTitle title={adding ? M.addTitle : M.sendTitle} subtitle={adding ? M.addSubtitle : M.sendSubtitle} />
      <ConnectGate label={M.connect}>
        <ErrorBoundary label={P.title} key={`${location.key}:${JSON.stringify(context)}:${mainAddress}`}>
          <TransferForm draft={draft} mainAddress={mainAddress} ignored={!!location.state?.addFunds && !draft} />
        </ErrorBoundary>
      </ConnectGate>
    </Page>
  );
}

function TransferForm({ draft, mainAddress, ignored }: { draft: FundingDraft | null; mainAddress: string; ignored: boolean }) {
  const [params, setParams] = useSearchParams();
  const direction = parseDirection(params.get("direction"));
  const copy = directionCopy(direction);

  const { balances, loading, walletBalanceState } = useFunds() as {
    balances?: unknown[]; loading?: boolean; walletBalanceState?: "ready" | "failed" | "loading";
  };
  const { localTradingAccounts, selectedWallet } = useConnectWalletProvider() as {
    localTradingAccounts?: unknown[];
    selectedWallet?: unknown;
  };
  const deposit = useDeposit();
  const withdraw = useWithdraw();
  const recovery = useDepositRecovery(mainAddress);
  const [fileReview, setFileReview] = useState(false);

  const rows = useMemo(
    () =>
      ((balances ?? []) as { asset?: { id: string; ticker: string; decimal?: number }; onChainBalance?: string; freeText?: string }[])
        .filter((b) => b?.asset)
        .map((b) => ({ id: b.asset!.id, ticker: b.asset!.ticker, decimals: b.asset!.decimal,
          funding: balanceText(b.onChainBalance), trading: balanceText(b.freeText) })),
    [balances]
  );

  const [assetId, setAssetId] = useState(draft?.assetId ?? params.get("asset") ?? "");
  const [amount, setAmount] = useState(direction === "to-trading" ? draft?.amount ?? "" : "");
  const [suggested, setSuggested] = useState(direction === "to-trading" && !!draft?.amount);
  const [sending, setSending] = useState(false);
  const submitting = useRef(false);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [phase, setPhase] = useState<TransferPhase>("preparing");
  const [result, setResult] = useState<TransferResultValue | null>(null);
  const [failure, setFailure] = useState(false);

  const row = assetId ? rows.find((r) => r.id === assetId || (!draft && r.ticker === assetId)) : rows[0];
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
  const maxCapacity = row ? exactCapacity({ ...capacityInput, fee: quotedFeeText(maxQuote) }) : null;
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
  const savedDeposit = direction === "to-trading" && (recovery.loading || recovery.failed || !!recovery.attempt);
  const unknownDetails = readiness.ok && !hasDecimals;
  const imprecise = readiness.ok && hasDecimals && !exactFundingAmount(readiness.text, decimals);
  const overCapacity = readiness.ok && capacity && capacity.max !== null &&
    fundingShortfall(readiness.text, capacity.max) !== null;
  const remainder = !busy && direction === "to-trading" && quoteAmount && readiness.ok && venueNative &&
    !wrongWallet && !missingFundingWallet && !overCapacity && !capacity?.blocked && (!needsLocalLimit || !!localLimit)
    ? walletRemainder({ isNative: row?.id === venueNative.id, amount: quoteAmount, decimals,
      balance: walletBalanceState === "ready" ? available : null,
      nativeBalance: walletBalanceState === "ready" ? nativeRow?.funding : null,
      nativeDecimals: venueNative.decimals, fee: quotedFeeText(quote) }) : null;
  const canSubmit = !savedDeposit && !(direction === "to-trading" && (fileReview || recovery.busy)) && !busy && readiness.ok && !!row && !missingFundingWallet && !wrongWallet && !unknownDetails && !imprecise &&
    !capacity?.blocked && !overCapacity && (!needsLocalLimit || !!localLimit) && !(direction === "to-trading" && quote.loading);

  const setDirection = (d: Direction) => {
    if (submitting.current || busy) return;
    // Direction lives in the URL so the form is linkable and the back button
    // works, per the routes decision.
    const next = new URLSearchParams(params);
    next.set("direction", d);
    if (row) next.set("asset", row.id);
    setParams(next, { replace: true });
    setAmount("");
    setSuggested(false);
  };

  // A result and its late callbacks belong to the wallet/page that submitted it.
  const submit = async () => {
    if (submitting.current || !canSubmit || !readiness.ok || !row) return;
    const canSend = () => mounted.current && liveIdentity.current === identity;
    const config = venueConfig.ok ? venueConfig.config : null;
    const context = fundingContext(mainAddress, config);
    const controls = { canSend, onProgress: (next: TransferPhase) => { if (canSend()) setPhase(next); } };
    submitting.current = true; setSending(true); setPhase("preparing"); setFailure(false);
    try {
      const outcome: TransferOutcome = direction === "to-trading"
        ? await deposit.mutateAsync({ asset: { id: row.id }, amount: readiness.text, account: selectedWallet as never, ...controls })
        : await withdraw.mutateAsync({ asset: row.id, amount: readiness.text, ...controls });
      if (!canSend()) return;
      // An absent receipt is never an optimistic success, including older adapters.
      const observed = outcome ?? { state: "unknown" as const };
      setResult({ outcome: observed, amount: readiness.text, ticker: row.ticker,
        context: context && config ? { ...context, gatewayUrl: config.gatewayUrl } : null });
      if (observed.state === "finalized" || observed.state === "requested") {
        setAmount(""); setSuggested(false);
      }
    } catch (e) {
      if (canSend()) {
        setFailure(true);
        toast.error(P.notSent, { description: e instanceof Error ? e.message : undefined });
      }
    } finally {
      submitting.current = false;
      if (canSend()) setSending(false);
    }
  };

  if (!busy && savedDeposit) return <DepositRecovery recovery={recovery} onDone={() => { setResult(null); setFailure(false); }} />;
  if (result) return <TransferResult result={result} back={() => { setResult(null); setFailure(false); }}
    tab={direction === "to-funding" ? HISTORY_TAB.withdrawals : HISTORY_TAB.deposits} />;

  return (
    <Card className="p-5 flex flex-col gap-4 [overflow-wrap:anywhere]">
      {direction === "to-trading" && <DepositRecoveryFile recovery={recovery} disabled={busy} onReviewChange={setFileReview} />}
      <fieldset disabled={busy} className="contents">
        <Segmented
          value={direction}
          onChange={(v) => setDirection(v as Direction)}
          items={[
            { value: "to-trading", label: M.toTrading },
            { value: "to-funding", label: M.toWallet },
          ]}
        />
      </fieldset>
      {ignored && <p role="status" className="text-sm text-muted">{T.ignored}</p>}
      {suggested && <p className="text-sm text-muted">{T.check} {T.notTrade}</p>}

      <div className="flex items-center justify-center gap-3 text-sm">
        <span className="font-semibold">{copy.from}</span>
        <RiArrowLeftRightLine className="w-4 h-4 text-muted" />
        <span className="font-semibold">{copy.to}</span>
      </div>

      <Field label={M.coin}>
        <Select disabled={busy} value={row?.id ?? ""} onChange={(e) => {
          setAssetId(e.target.value); setAmount(""); setSuggested(false);
        }}>
          {!row && <option value="">{loading ? T.loadingCoin : T.pickCoin}</option>}
          {rows.map((r) => (
            <option key={r.id} value={r.id}>
              {r.ticker}
            </option>
          ))}
        </Select>
      </Field>
      {assetId && !row && !loading && <p role="alert" className="text-xs text-down">{T.chooseCoin}</p>}

      {/*
        Said at the input, not at the confirmation. 5.11's second rule: the form
        knows everything needed to say "you cannot move anything" before the
        user types, and failing later turns a hint into a dead end.
      */}
      {limitReason && (
        <p role="alert" className="text-xs text-down">
          {limitReason}
        </p>
      )}
      {needsLocalLimit && !localLimit && <p role="status" className="text-xs text-muted">
        {!hasDecimals ? T.coinDetails : localCheck.loading ? L.checking : L.failed}
      </p>}
      {needsLocalLimit && localCheck.failed && !localCheck.loading &&
        <Button variant="secondary" disabled={busy || !localCheck.canRefresh} onClick={() => { void localCheck.refresh(); }}>{L.retry}</Button>}
      {localLimit && !localLimit.blocked && row && <p className="text-xs text-muted">
        {L.keep(amountText(localMinimum, 38, "up"), row.ticker)}
      </p>}

      <Field
        label={M.amount}
        hint={
          row
            ? `${copy.from}: ${available === null ? UNKNOWN_FIGURE : amountText(available, 38, "down")} ${row.ticker}`
            : undefined
        }
      >
        <div className="flex gap-2">
          <Input
            disabled={busy}
            inputMode="decimal"
            value={amount}
            onChange={(e) => { setAmount(e.target.value); setSuggested(false); }}
            placeholder="0.00"
            className="flex-1 min-w-0"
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
      </Field>
      {amountProblem && (
        <p role="alert" className="text-[11px] text-down -mt-2">
          {amountProblem}
        </p>
      )}
      {imprecise && <p role="alert" className="text-xs text-down">{T.precise}</p>}
      {unknownDetails && !needsLocalLimit && <p role="alert" className="text-xs text-down">{T.coinDetails}</p>}
      {overCapacity && capacity && capacity.max !== null && row && <p role="alert" className="text-xs text-down">
        {(needsLocalLimit ? L.tooMuch : T.tooMuch)(amountText(capacity.max, 38, "down"), row.ticker)}
      </p>}
      {wrongWallet && <p role="alert" className="text-xs text-down">{T.walletChanged}</p>}

      {row && available === null && !needsLocalLimit && <p role="status" className="text-xs text-muted">{T.balanceUnknown}</p>}
      {direction === "to-trading" && row && !limitReason && (
        <p role="status" className="text-xs text-muted">
          {shownQuote.loading ? T.feePending : fee === null ? T.feeUnknown
            : T.feeEstimate(amountText(fee, 38, "up"), nativeSymbol)}
        </p>
      )}
      {direction === "to-trading" && row?.id === venueNative?.id && existential === null &&
        <p role="status" className="text-xs text-muted">{T.reserveUnknown}</p>}
      {direction === "to-trading" && quoteAmount && fee === null && !shownQuote.loading && !limitReason &&
        <Button variant="secondary" disabled={busy} onClick={() => { void quote.refresh(); void maxQuote.refresh(); }}>{T.retryFee}</Button>}

      {remainder && row && <WalletRemainder estimate={remainder} coin={row.ticker} nativeCoin={nativeSymbol}
        isNative={row.id === venueNative?.id} walletState={walletBalanceState} />}

      {/* A precondition the amount field cannot express, named before the
          button rather than after the signature. */}
      {!readiness.ok && readiness.reason && (
        <p role="alert" className="text-xs text-muted">{readiness.reason}</p>
      )}
      {/* Where the setup actually is (review 2026-11-18, 3.1 C6), shown with
          the sentence that asks for it and never on its own. */}
      {!readiness.ok && readiness.reason === T.needsDevice && (
        <Link to={WALLET.accounts} className="text-xs text-accent-2 font-semibold">{DEVICE_ACCESS.setup}</Link>
      )}

      {missingFundingWallet && (
        <p className="text-xs text-muted">{M.walletFirst}</p>
      )}

      {/* What follows a send, said before the wallet opens (review of sprint 2): the
          network sends the coins (ruling 74), and collecting by hand, with its fee, is
          the fallback. */}
      {direction === "to-funding" && <p role="note" className="text-xs text-muted">{S.collect}</p>}
      {direction === "to-funding" && <p role="note" className="text-xs text-muted">{S.collectFallback}</p>}
      {failure && <p role="alert" className="text-xs text-down">{P.notSent}</p>}
      {busy && <p role="status" className="text-sm">{P[phase]}</p>}
      {direction === "to-trading" && fileReview && <p role="status" className="text-sm">{R.filePause}</p>}

      <Button
        full
        size="lg"
        onClick={submit}
        disabled={!canSubmit}
      >
        {busy ? <Spinner className="w-4 h-4" /> : copy.action}
      </Button>

      <div className="flex gap-2 text-xs text-muted border-t border-border pt-3">
        <RiInformationLine className="w-4 h-4 shrink-0 text-accent-2" />
        <span>
          {/* The sentence that stops someone thinking this is an exit. */}
          {M.sameNetwork(CHAIN.name)}{" "}
          <Link to={WALLET.bridge} state={suggested && draft && draft.assetId === row?.id ? { addFunds: draft } : undefined} className="text-accent-2 font-semibold">
            {M.otherNetwork}
          </Link>
        </span>
      </div>
    </Card>
  );
}
