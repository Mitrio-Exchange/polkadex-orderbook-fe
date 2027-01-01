import BigNumber from "bignumber.js";
import { canonicalAmountText } from "@/lib/amount/amountFormat";
import { BridgeStopped } from "@/lib/bridge/stopped";
import { BridgePrecisionError, fitsScale } from "@/lib/bridge/units";
import { AMOUNT_INPUT } from "@/copy/amountInput";
import { useEffect, useId, useRef, useState } from "react";
import {
  RiArrowDownSLine,
  RiArrowLeftRightLine,
  RiInformationLine,
  RiWallet3Line,
} from "@remixicon/react";
import { useLocation } from "react-router-dom";
import { venueConfig } from "@/config/venue";
import { exactFundingAmount, fundingContext, readFundingDraft, type FundingDraft } from "@/lib/wallet/fundingDraft";
import { useOrderbookService } from "@orderbook/core/providers/public/orderbookServiceProvider/useOrderbookService";
import { toast } from "sonner";
import { useAccount, useWalletClient } from "wagmi";
import { useWeb3Modal } from "@web3modal/wagmi/react";
import { useProfile } from "@orderbook/core/providers/user/profile";

import { Page, PageTitle, ConnectGate } from "./_shared";
import { bridgeCosts } from "@/lib/bridge/feeBreakdown";
import { BridgeFees, feeDescription } from "@/components/bridge/BridgeFees";
import { useBridgeTerms, type BridgeTermsState } from "@/lib/hyperbridge/useBridgeTerms";
import { useSubstrateNativeBalance } from "@/lib/hyperbridge/useSubstrateNativeBalance";
import { Card, Button, Select, Input, Field, Segmented } from "@/ui";
import {
  BRIDGE_CHAINS,
  EVM_NETWORK,
  getRouteSupportedTokens,
  RELAYER_FEE,
  type BridgeTokenConfig,
} from "@/config/bridge";
import { activeNetwork } from "@/config/activeNetwork";
import { bridgeExecutionEnabled } from "@/config/wagmi";
import { BridgeWalletProvider } from "@/components/bridge/Web3ModalProvider";
import { BridgeProvider, useBridgeProvider } from "@/components/bridge/BridgeProvider";
import { transferTokens } from "@/lib/hyperbridge/ethereumToSubstrate";
import { transferSubstrateToEvm } from "@/lib/hyperbridge/substrateToEthereum";
import { amountForDisplay, canSubmitAmount, describeAmountProblem } from "@/lib/amount/amountInput";
import { bridgeCapacity } from "@/lib/wallet/capacity";
import { displaySymbol } from "@/lib/chain/displaySymbol";
import { CHAIN } from "@/config/brand";
import { BRIDGE as B } from "@/copy/bridge";

/**
 * Cross-chain bridge powered by Hyperbridge (ISMP) - NOT Thea/XCM.
 *
 * Driven by the REAL vendored config (`src/config/bridge.ts`). One <BridgeForm> backs
 * two screens, gated by VITE_PROJECT_ID:
 *  • Staged (default): config-only preview; no wallet stack; sending and wallet connection are unavailable.
 *  • Live: wagmi + Web3Modal + BridgeProvider. Real EVM connect, live selected-asset
 *    balance, and on-chain submit - deposit via transferTokens(), withdraw via
 *    transferSubstrateToEvm(). The form is controlled and drives the provider's
 *    direction/asset/amount so balances track the selection.
 */

const AUTOSWAP_PDEX = 1.5; // min PDEX kept tradable; below this we auto-swap a slice for gas
/*
  Bridge-local aliasing, composed with the chain-wide display mapping.

  WETH shows as ETH HERE because on the EVM side you are bridging native ether.
  That alias is deliberately NOT in `displaySymbol`: on a balance list WETH and
  ETH are different assets, and relabelling one as the other would misdescribe
  what someone holds.

  `displaySymbol` on the outside handles the native token's rename, so a bridged
  native asset reads correctly too.
*/
const display = (ticker: string) =>
  displaySymbol(ticker === "WETH" ? "ETH" : ticker);

const coinLabel = (token: BridgeTokenConfig) => `${display(token.ticker)} - ${token.name}`;

const EVM = EVM_NETWORK;
const SUBSTRATE = BRIDGE_CHAINS.polkadex;
const TOKENS = getRouteSupportedTokens(EVM.id, SUBSTRATE.id);

function useFormState() {
  const [dir, setDir] = useState<"in" | "out">("in"); // in = deposit, out = withdraw
  const [tokenId, setTokenId] = useState(TOKENS[0]?.id ?? "weth");
  const [amount, setAmount] = useState("");
  const token = TOKENS.find((t) => t.id === tokenId) ?? TOKENS[0];
  return { dir, setDir, tokenId, setTokenId, amount, setAmount, token };
}
type FormState = ReturnType<typeof useFormState>;

interface FormProps {
  state: FormState;
  evmReady?: boolean;
  evmActionLabel?: string;
  evmLabel?: string;
  balance?: number;
  balanceLoading?: boolean;
  /** PDEX held on Polkadex. The whole gas question turns on this. */
  pdexBalance?: number | null;
  submitting?: boolean;
  onConnectEvm?: () => void;
  outboundId?: number;
  outboundPlaces?: number;
  /** What the bridge asks now. Missing in the preview, which reads nothing. */
  rules?: BridgeTermsState;
  onSubmit?: (amount: string, token: BridgeTokenConfig, isDeposit: boolean, shownFee: bigint) => void;
}

function TradeNeed({ draft }: { draft: FundingDraft }) {
  const { assets } = useOrderbookService();
  const coin = assets.find(asset => asset.id === draft.assetId);
  if (!coin) return null;
  const amount = draft.amount && exactFundingAmount(draft.amount, coin.decimal) ? draft.amount : null;
  return <div className="text-sm">
    <p>{B.tradeNeed(coin.ticker, amount)}</p>
    <p className="text-muted">{B.checkCoin}</p>
  </div>;
}

function BridgeForm({
  state, evmReady, evmActionLabel, evmLabel, balance, balanceLoading, pdexBalance = null,
  submitting, onConnectEvm, onSubmit, outboundId, outboundPlaces, rules,
}: FormProps) {
  const { dir, setDir, tokenId, setTokenId, amount, setAmount, token } = state;
  const { selectedAddresses } = useProfile();
  const polkadexAddress = selectedAddresses?.mainAddress;

  const location = useLocation();
  const context = fundingContext(polkadexAddress ?? "", venueConfig.ok ? venueConfig.config : null);
  const draft = readFundingDraft(location.state, context);
  const isDeposit = dir === "in";
  const sourceChain = isDeposit ? EVM : SUBSTRATE;
  const destChain = isDeposit ? SUBSTRATE : EVM;

  /*
    THE SCREEN THE ORIGINAL BUG WAS REPORTED FROM.

    A tester with 0.148 ETH typed `.12` and was told "Must be a number". MM never
    had that regex, so `.12` worked here - but `parseFloat(amount) || 0` has the
    other half of the same defect: "abc" became 0, which then simply disabled the
    button with no explanation at all. Silent refusal is not better than a wrong
    message; it is the same dead end with less information.
  */
  const amt = amountForDisplay(amount);
  const places = isDeposit ? token.decimals : outboundPlaces;
  const exact = canonicalAmountText(amount);
  const terms = rules?.terms;
  const inCoins = (units: bigint) => new BigNumber(units.toString()).shiftedBy(-(places ?? token.decimals));
  const bridgeFee = terms ? inCoins(terms.fee) : null;
  const most = terms && terms.most !== null ? inCoins(terms.most) : null;
  const rulesProblem = !exact || !terms || !bridgeFee ? null
    : new BigNumber(exact).lt(inCoins(terms.least)) && terms.least > 1n ? B.least(inCoins(terms.least).toFixed(), display(token.ticker))
      : most?.lt(exact) ? B.most(most.toFixed(), display(token.ticker))
        : typeof balance === "number" && bridgeFee.gt(0) && bridgeFee.lt(balance) && bridgeFee.plus(exact).gt(balance)
          ? B.feeOnTop(bridgeFee.toFixed(), new BigNumber(balance).minus(bridgeFee).toFixed(), display(token.ticker)) : null;
  const amountProblem = describeAmountProblem(amount, {
    balance: typeof balance === "number" ? balance : null,
    ticker: display(token.ticker),
  }) ?? (exact && places !== undefined && !fitsScale(exact, places)
    ? B.precision(places)
    : exact && typeof balance === "number" && new BigNumber(exact).gt(balance)
      ? AMOUNT_INPUT.balance(new BigNumber(balance).toFixed(), display(token.ticker))
      : rulesProblem);

  /*
    UX learnings 7.7. Max used to do `setAmount(String(balance))` and the check
    was `amount > balance`. When the bridged asset IS the gas currency those are
    the same balance, so Max produced an amount that PASSED validation and then
    failed on chain for insufficient gas. The code was written for the USDC
    route, where the two differ and the omission is invisible.

    `isDeposit` means EVM -> Polkadex, so the source chain is EVM and its gas is
    ETH. `token.ticker === "ETH"` is therefore the native case for this leg.
  */
  const assetIsGasCurrency = isDeposit && display(token.ticker) === "ETH";
  const unavailable = !!onSubmit && !isDeposit && outboundId === undefined;
  const unread = !!onSubmit && (balance === undefined || !Number.isFinite(balance) || balance < 0);
  const needsWallet = !!onSubmit && !evmReady;
  const setupFirst = isDeposit && needsWallet;
  const checking = !setupFirst && (!!balanceLoading || rules?.status === "reading");
  const shut = rules?.status === "closed" ? B.notOpen(display(token.ticker)) : rules?.status === "unread" ? B.feeUnread : null;
  const capacity = checking || shut || unavailable || unread
    ? { movable: false as const, reason: shut ?? (unavailable ? B.missingRoute : B.unread) }
    : bridgeCapacity({
        coin: display(token.ticker),
        places,
        assetIsGasCurrency,
        assetBalance: typeof balance === "number" ? balance : null,
        gasBalance: typeof balance === "number" && assetIsGasCurrency ? balance : null,
        /*
          NULL, and this was wrong in my first version.

          I passed the relayer's share of the amount here, which is the RELAYER FEE - a different
          cost with a different payer. feeBreakdown.ts records one, when there is one, as
          `payer: "from-the-amount"`: it is deducted from what the user receives,
          not from the balance that pays gas. Reserving it here double-counted it,
          and it says nothing about the constraint that actually binds.

          Source-chain gas is genuinely unquotable from this screen - the same
          position gasReadiness() takes, reporting it as unknown rather than zero.
          So it is null, and for a native asset that means Max is disabled with an
          explanation rather than filled with a figure known to fail.
        */
        gas: null,
        coinFee: bridgeFee?.toNumber(),
        most: most?.toNumber(),
      });


  // An EVM wallet is needed on both sides: the funding source (deposit) or the
  // receiving address (withdraw).
  const summaryId = useId();
  const fromId = useId();
  const toId = useId();
  const problemId = useId();
  const reasonId = useId();
  const unknownMax = typeof balance === "number" && capacity.movable && capacity.max === null;
  const walletId = useId();
  const statusId = useId();
  const maxReason = checking ? statusId : setupFirst && unread ? walletId
    : !capacity.movable || unknownMax ? reasonId : undefined;
  const amountDetails = [amountProblem && problemId, maxReason].filter(Boolean).join(" ") || undefined;
  const preview = !onSubmit;
  const returnFocus = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (submitting) return;
    const button = returnFocus.current;
    returnFocus.current = null;
    if (button && document.activeElement === document.body) button.focus();
  }, [submitting]);
  const assetTicker = display(token.ticker);
  const sourceNativeTicker = display(sourceChain.nativeCurrency.symbol);
  const costs = bridgeCosts({
    amount: amt,
    assetTicker,
    sourceNativeTicker,
    // The setting is in the smallest unit of the coin. This takes the part of the amount that it is.
    relayerFeeRate: amt > 0 ? Number(RELAYER_FEE) / 10 ** (places ?? token.decimals) / amt : 0,
    bridgeFee: shut ? undefined : bridgeFee?.toNumber() ?? null,
    minPdexForGas: AUTOSWAP_PDEX,
    pdexBalance,
    // E12-S16: do not promise conversion until that route actually exists.
    autoGasEnabled: false,
  });
  const canSubmit =
    !!exact && !amountProblem && capacity.movable &&
    canSubmitAmount(amount, {
      balance: typeof balance === "number" ? balance : null,
    }) &&
    evmReady &&
    !!polkadexAddress &&
    !submitting;

  return (
    <Card className="bridge-form p-[12px] sm:p-5 flex flex-col gap-3 [overflow-wrap:anywhere]">
      {isDeposit && draft && <TradeNeed draft={draft} />}
      <Segmented
        besidePrimary={!preview}
        value={dir}
        onChange={(v) => setDir(v as "in" | "out")}
        items={[
          { value: "in", label: B.toNetwork(SUBSTRATE.name) },
          { value: "out", label: B.toNetwork(EVM.name) },
        ]}
        className="bridge-directions mb-1 [&>button]:min-h-[44px] [&>button]:px-[8px]"
      />

      <div className="bridge-networks grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-[8px]">
        <ChainBox id={fromId} role={B.from} name={sourceChain.name} />
        <button
          onClick={() => setDir(isDeposit ? "out" : "in")}
          className="trade-focus grid place-items-center justify-self-center w-[44px] h-[44px] rounded-lg bg-surface-2 border border-border text-muted hover:text-text transition"
          aria-label={B.swap}
          aria-describedby={`${fromId} ${toId}`}
        >
          <RiArrowLeftRightLine className="w-[16px] h-[16px]" />
        </button>
        <ChainBox id={toId} role={B.to} name={destChain.name} />
      </div>

      {preview ? (
        <p role="status" className="text-sm text-muted">{B.preview}</p>
      ) : evmReady ? (
        <div className="flex items-center gap-2 text-xs text-muted">
          <RiWallet3Line className="w-4 h-4" /> {B.linked}
          {evmLabel ? <span className="mono"> · {evmLabel}</span> : null}
        </div>
      ) : (
        <Button id={walletId} variant="secondary" size="sm" className="min-h-[44px]" aria-haspopup="dialog" onClick={onConnectEvm}>
          {evmActionLabel}
        </Button>
      )}

      <Field label={B.coin}>
        {/* A native select keeps the platform picker but cannot wrap its closed value. */}
        <span className="relative flex items-center gap-[4px] min-h-[46px] pl-[6px] pr-[2px] sm:px-[12px] py-[10px] bg-surface-2 border border-border rounded-xl focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-text">
          <span aria-hidden="true" className="min-w-0 flex-1 text-sm leading-[1.25] font-semibold [overflow-wrap:anywhere]">
            {coinLabel(token)}
          </span>
          <RiArrowDownSLine aria-hidden="true" className="w-[16px] h-[16px] shrink-0" />
          <Select className="absolute inset-0 h-full !p-0 opacity-0 cursor-pointer scroll-mt-[1.75rem] scroll-mb-[calc(40dvh+1.5rem+6px)] md:scroll-mb-[6px] md:scroll-mt-[min(45dvh,calc(6rem+6px))]"
            value={tokenId} onChange={(e) => setTokenId(e.target.value)}>
            {TOKENS.map((t) => <option key={t.id} value={t.id}>{coinLabel(t)}</option>)}
          </Select>
        </span>
      </Field>

      <Field label={B.amount}>
        <Input
          className="min-h-[44px] px-[12px]"
          aria-invalid={amountProblem ? true : undefined}
          aria-describedby={amountDetails}
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0.00"
        />
      </Field>
      {!capacity.movable && !checking && (shut || !(setupFirst && unread)) && (
        <p id={reasonId} role="alert" className="text-xs text-failure mt-1">
          {capacity.reason}
        </p>
      )}
      {unknownMax && (
        <p id={reasonId} className="text-xs text-muted mt-1">
          {/* Says why Max is unavailable. A disabled control with no reason
              is the defect 5.8 is about. */}
          {assetIsGasCurrency ? B.maxUnknown(display(token.ticker), sourceChain.name) : B.tiny}
        </p>
      )}
      {amountProblem && (
        <p id={problemId} role="alert" className="text-xs text-failure mt-1">
          {amountProblem}
        </p>
      )}
      {typeof balance === "number" && (
        <div className="flex flex-wrap items-center justify-between text-xs text-muted -mt-1">
          <span>
            {B.balance}: <span className="mono">{new BigNumber(balance).toFixed()}</span> {display(token.ticker)}
          </span>
          {/*
            Fills the CAPACITY, not the balance. Disabled when no maximum
            can be computed - for native ETH that is the honest state,
            because gas leaves this same balance and we cannot quote it.
          */}
          <button
            aria-describedby={maxReason}
            className="min-w-[44px] min-h-[44px] text-text underline trade-focus font-semibold disabled:opacity-40"
            disabled={!capacity.movable || capacity.max === null}
            onClick={() =>
              capacity.movable &&
              capacity.max !== null &&
              setAmount(new BigNumber(capacity.max).toFixed())
            }
          >
            {B.max}
          </button>
        </div>
      )}

      {/*
        Was a flat three-row list: a relayer fee in USDC, a source gas
        "Quoted at signing", and a receipt - three tokens and two wallets
        stacked in one column, which reads as being charged several times
        for one thing. BridgeFees groups by WHO PAYS, and pulls the PDEX
        problem out of the number panel into prose, because
        "the fee is in a token you do not hold yet" is a comprehension
        problem and no number of decimal places fixes it.
      */}
      <BridgeFees
        summaryId={summaryId}
        costs={costs}
        assetTicker={assetTicker}
        sourceNativeTicker={sourceNativeTicker}
      />

      {onSubmit && (
        <span id={statusId} role="status" className={checking && !submitting ? "text-xs text-muted" : "sr-only"}>
          {submitting ? B.pending : checking ? B.checking : null}
        </span>
      )}
      {onSubmit && (
        <Button
          full size="lg" disabled={!canSubmit} aria-busy={submitting}
          aria-describedby={canSubmit ? feeDescription(summaryId, costs)
            : submitting ? undefined : needsWallet ? walletId
            : amountProblem || !capacity.movable ? amountDetails : undefined}
          onClick={event => {
            if (!canSubmit || !exact || !terms) return;
            const button = event.currentTarget;
            returnFocus.current = document.activeElement === button ? button : null;
            onSubmit(exact, token, isDeposit, terms.fee);
          }}
        >
          {submitting ? B.pending : amt > 0 ? B.send(display(token.ticker)) : B.amountNeeded}
        </Button>
      )}

      <p className="text-xs text-muted flex gap-2">
        <RiInformationLine className="w-4 h-4 shrink-0" />
        {/*
          UX learnings 7.8: when funds cross two hops to become usable, the
          first hop must NAME the second. "Your Polkadex balance" implied
          the funds would be tradable. They are not - bridging lands them in
          the funding account, and moving to trading is a separate step with
          its own extrinsic. Two testers filed that gap as a bug.
        */}
        {isDeposit ? B.inbound(destChain.name) : B.outbound(destChain.name)}
      </p>
    </Card>
  );
}

/** Config-only preview (default). No wallet stack mounted. */
function BridgeStaged() {
  const state = useFormState();
  return <BridgeForm state={state} />;
}

/** Wallet providers can wrap the explicit request-refused code in several causes. */
function walletDeclined(error: unknown): boolean {
  const seen = new Set<object>();
  while (typeof error === "object" && error !== null && !seen.has(error)) {
    if ("code" in error && error.code === 4001) return true;
    seen.add(error);
    error = "cause" in error ? error.cause : undefined;
  }
  return false;
}

/** Real execution: EVM connect (Web3Modal) + live balance + on-chain submit. */
function BridgeLiveInner() {
  const state = useFormState();
  const { open } = useWeb3Modal();
  const { address: evmAddress, isConnected, chainId } = useAccount();
  const { data: walletClient } = useWalletClient();
  const { selectedAddresses } = useProfile();
  const polkadexAddress = selectedAddresses?.mainAddress;
  // Live PDEX balance. The fee panel needs it to tell the difference between
  // "you have gas", "we will convert some for you" and "this will not work
  // yet" - three answers that look identical without it.
  const { balance: pdexBalance } = useSubstrateNativeBalance(polkadexAddress);

  const [submitting, setSubmitting] = useState(false);
  const bridge = useBridgeProvider();
  const { refresh: refreshRules, ...rules } = useBridgeTerms(state.token, state.dir === "in");

  // Drive the provider from the controlled form so live balances track the selection.
  useEffect(() => {
    // Feeding the provider a 0 for junk input is harmless here - it drives fee
    // estimation, not a submission - but it must not be `parseFloat`, or ".12"
    // and "abc" would both reach it as numbers of different validity.
    bridge.setTransferAmount(amountForDisplay(state.amount));
  }, [state.amount]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    bridge.onSelectAsset(state.token);
  }, [state.tokenId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const wantEvmSource = state.dir === "in";
    if (bridge.isEvmSource !== wantEvmSource) bridge.onSwitchChain();
  }, [state.dir]); // eslint-disable-line react-hooks/exhaustive-deps

  // The controlled form updates before the provider follows its selection.
  const balanceLoading = bridge.sourceBalancesLoading ||
    bridge.isEvmSource !== (state.dir === "in") || bridge.selectedAsset.id !== state.token.id;
  const needsNetworkSwitch = state.dir === "in" && isConnected && !!evmAddress && chainId !== EVM.chainId;
  const evmReady = isConnected && !!evmAddress && (state.dir === "out" || (!!walletClient && !needsNetworkSwitch));

  // A symbol alone is not enough to select an outbound asset.
  const configured = state.token.chains.polkadex?.assetId;
  const discovered = bridge.substrateAssetIds.get(state.token.ticker.toUpperCase());
  const outboundPlaces = bridge.substrateDecimals.get(state.token.ticker.toUpperCase());
  const outboundId = outboundPlaces !== undefined && Number.isInteger(outboundPlaces) &&
    outboundPlaces > 0 && outboundPlaces <= 255 && configured && configured === discovered && /^(0|[1-9]\d*)$/.test(configured)
    && Number.isSafeInteger(Number(configured)) ? Number(configured) : undefined;

  const onSubmit = async (amt: string, token: BridgeTokenConfig, isDeposit: boolean, shownFee: bigint) => {
    if (!polkadexAddress || !evmAddress || !evmReady) return;
    try {
      setSubmitting(true);
      if (isDeposit) {
        if (!walletClient) return;
        await transferTokens({
          amount: amt,
          recipient: polkadexAddress,
          token,
          shownFee,
          walletClient,
          address: evmAddress,
        });
        toast.info(B.sent(EVM.name), { description: B.inbound(SUBSTRATE.name) });
      } else {
        if (outboundId === undefined) return;
        await transferSubstrateToEvm({
          amount: amt,
          recipient: evmAddress,
          senderAddress: polkadexAddress,
          assetId: outboundId,
          token,
          shownFee,
          expectedDecimals: outboundPlaces,
        });
        toast.info(B.sent(SUBSTRATE.name), { description: B.outbound(EVM.name) });
      }
    } catch (e) {
      if (e instanceof BridgePrecisionError) {
        toast.error(B.precision(e.places));
      } else if (walletDeclined(e)) {
        toast.error(B.declined, { description: B.afterDecline });
      } else if (e instanceof BridgeStopped) {
        if (e.reason === "refused") toast.error(B.refused, { description: B.afterRefused });
        else toast.error(B.notSent, { description: B.stopped[e.reason] });
        if (e.reason === "changed" || e.reason === "closed") refreshRules();
      } else {
        toast.error(B.unknown, { description: B.afterUnknown });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BridgeForm
      state={state}
      evmReady={evmReady}
      evmActionLabel={needsNetworkSwitch ? B.switchNetwork(EVM.name) : B.connectOther(EVM.name)}
      evmLabel={evmAddress ? `${evmAddress.slice(0, 6)}…${evmAddress.slice(-4)}` : undefined}
      outboundId={outboundId}
      outboundPlaces={outboundId === undefined ? undefined : outboundPlaces}
      rules={rules}
      balanceLoading={balanceLoading}
      balance={balanceLoading ? undefined : bridge.selectedAssetBalance}
      // The gas question turns entirely on this number: Polkadex charges its
      // fee in PDEX, and a first-time bridger holds none.
      pdexBalance={pdexBalance}
      submitting={submitting}
      onConnectEvm={() => needsNetworkSwitch ? open({ view: "Networks" }) : open()}
      onSubmit={onSubmit}
    />
  );
}

export function Bridge() {
  const notOnMainnet = activeNetwork.network === "mainnet" && !(bridgeExecutionEnabled && EVM.chainId === 1);
  return (
    <Page className="max-w-md px-[12px] sm:px-4">
      <PageTitle title={B.title} subtitle={B.subtitle} />
      {notOnMainnet ? <p role="status">{B.mainnetUnavailable}</p> : bridgeExecutionEnabled ? (
        <ConnectGate label={B.connectMain(CHAIN.name)}>
          <BridgeWalletProvider>
            <BridgeProvider>
              <BridgeLiveInner />
            </BridgeProvider>
          </BridgeWalletProvider>
        </ConnectGate>
      ) : <BridgeStaged />}
    </Page>
  );
}

function ChainBox({ id, role, name }: { id: string; role: string; name: string }) {
  return (
    <div id={id} className="bg-surface-2 border border-border rounded-xl px-[12px] py-2 min-w-0">
      <div className="text-xs text-muted">{role}</div>
      <div className="text-sm font-semibold">{name}</div>
    </div>
  );
}

