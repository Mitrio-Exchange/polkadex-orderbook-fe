import { useEffect, useState } from "react";
import {
  RiArrowLeftRightLine,
  RiInformationLine,
  RiWallet3Line,
} from "@remixicon/react";
import { toast } from "sonner";
import { useAccount, useWalletClient } from "wagmi";
import { useWeb3Modal } from "@web3modal/wagmi/react";
import { useProfile } from "@orderbook/core/providers/user/profile";

import { Page, PageTitle, ConnectGate } from "./_shared";
import { BridgeFees } from "@/components/bridge/BridgeFees";
import { useSubstrateNativeBalance } from "@/lib/hyperbridge/useSubstrateNativeBalance";
import { Card, Button, Select, Input, Field, Segmented } from "@/ui";
import {
  BRIDGE_CHAINS,
  getRouteSupportedTokens,
  getRouteConfig,
  type BridgeTokenConfig,
} from "@/config/bridge";
import { bridgeExecutionEnabled } from "@/config/wagmi";
import { BridgeWalletProvider } from "@/components/bridge/Web3ModalProvider";
import { BridgeProvider, useBridgeProvider } from "@/components/bridge/BridgeProvider";
import { transferTokens } from "@/lib/hyperbridge/ethereumToSubstrate";
import { transferSubstrateToEvm } from "@/lib/hyperbridge/substrateToEthereum";
import { amountForDisplay, canSubmitAmount, describeAmountProblem } from "@/lib/amount/amountInput";
import { bridgeCapacity } from "@/lib/wallet/capacity";
import { displaySymbol } from "@/lib/chain/displaySymbol";
import { CHAIN } from "@/config/brand";

/**
 * Cross-chain bridge powered by Hyperbridge (ISMP) - NOT Thea/XCM.
 *
 * Driven by the REAL vendored config (`src/config/bridge.ts`). One <BridgeForm> backs
 * two screens, gated by VITE_WALLETCONNECT_PROJECT_ID:
 *  • Staged (default): config-only preview; no wallet stack; submit/connect are stubs.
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

const EVM = BRIDGE_CHAINS.sepolia;
const SUBSTRATE = BRIDGE_CHAINS.polkadex;
const TOKENS = getRouteSupportedTokens(EVM.id, SUBSTRATE.id);
const ROUTE = getRouteConfig(EVM.id, SUBSTRATE.id);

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
  evmConnected: boolean;
  evmLabel?: string;
  balance?: number;
  /** PDEX held on Polkadex. The whole gas question turns on this. */
  pdexBalance?: number;
  submitting?: boolean;
  onConnectEvm: () => void;
  onSubmit: (amount: number, token: BridgeTokenConfig, isDeposit: boolean) => void;
}

function BridgeForm({ state, evmConnected, evmLabel, balance, pdexBalance = 0, submitting, onConnectEvm, onSubmit }: FormProps) {
  const { dir, setDir, tokenId, setTokenId, amount, setAmount, token } = state;
  const { selectedAddresses } = useProfile();
  const polkadexAddress = selectedAddresses?.mainAddress;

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
  const amountProblem = describeAmountProblem(amount, {
    balance: typeof balance === "number" ? balance : null,
    ticker: display(token.ticker),
  });
  const relayerRate = ROUTE?.relayerFeeRate ?? 0.0012;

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
  const capacity = bridgeCapacity({
    assetIsGasCurrency,
    assetBalance: typeof balance === "number" ? balance : null,
    gasBalance: typeof balance === "number" && assetIsGasCurrency ? balance : null,
    /*
      NULL, and this was wrong in my first version.

      I passed `amt * relayerRate` here, which is the RELAYER FEE - a different
      cost with a different payer. feeBreakdown.ts already records it as
      `payer: "from-the-amount"`: it is deducted from what the user receives,
      not from the balance that pays gas. Reserving it here double-counted it,
      and it says nothing about the constraint that actually binds.

      Source-chain gas is genuinely unquotable from this screen - the same
      position gasReadiness() takes, reporting it as unknown rather than zero.
      So it is null, and for a native asset that means Max is disabled with an
      explanation rather than filled with a figure known to fail.
    */
    gas: null,
  });


  // An EVM wallet is needed on both sides: the funding source (deposit) or the
  // receiving address (withdraw).
  const evmRole = isDeposit ? `funding wallet (${EVM.name})` : `EVM wallet to receive (${EVM.name})`;
  const canSubmit =
    capacity.movable &&
    canSubmitAmount(amount, {
      balance: typeof balance === "number" ? balance : null,
    }) &&
    evmConnected &&
    !!polkadexAddress &&
    !submitting;

  return (
    <Page className="max-w-md">
      <PageTitle title="Bridge" subtitle="Cross-chain bridge powered by Hyperbridge" />
      <ConnectGate label={`Connect your ${CHAIN.name} account to bridge`}>
        <Card className="p-5 flex flex-col gap-3">
          <Segmented
            value={dir}
            onChange={(v) => setDir(v as "in" | "out")}
            items={[
              { value: "in", label: "Deposit" },
              { value: "out", label: "Withdraw" },
            ]}
            className="mb-1"
          />

          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            <ChainBox role="From" name={sourceChain.name} />
            <button
              onClick={() => setDir(isDeposit ? "out" : "in")}
              className="grid place-items-center w-8 h-8 rounded-lg bg-surface-2 border border-border text-muted hover:text-text transition"
              aria-label="Swap direction"
            >
              <RiArrowLeftRightLine className="w-4 h-4" />
            </button>
            <ChainBox role="To" name={destChain.name} />
          </div>

          {evmConnected ? (
            <div className="flex items-center gap-2 text-xs text-muted">
              <RiWallet3Line className="w-4 h-4" /> Connected {evmRole}
              {evmLabel ? <span className="mono"> · {evmLabel}</span> : null}
            </div>
          ) : (
            <Button variant="secondary" size="sm" onClick={onConnectEvm}>
              Connect {evmRole}
            </Button>
          )}

          <Field label="Token">
            <Select value={tokenId} onChange={(e) => setTokenId(e.target.value)}>
              {TOKENS.map((t) => (
                <option key={t.id} value={t.id}>
                  {display(t.ticker)} - {t.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Amount">
            <Input
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
            />
          </Field>
          {!capacity.movable && (
            <p role="alert" className="text-[11px] text-down mt-1">
              {capacity.reason}
            </p>
          )}
          {capacity.movable && capacity.max === null && assetIsGasCurrency && (
            <p className="text-[11px] text-muted mt-1">
              {/* Says why Max is unavailable. A disabled control with no reason
                  is the defect 5.8 is about. */}
              Leave some {display(token.ticker)} for gas on {sourceChain.name} -
              we cannot estimate it from here, so there is no Max for this asset.
            </p>
          )}
          {amountProblem && (
            <p role="alert" className="text-[11px] text-down mt-1">
              {amountProblem}
            </p>
          )}
          {typeof balance === "number" && (
            <div className="flex justify-between text-xs text-muted -mt-1">
              <span>
                Balance: <span className="mono">{balance.toFixed(4)}</span> {display(token.ticker)}
              </span>
              {/*
                Fills the CAPACITY, not the balance. Disabled when no maximum
                can be computed - for native ETH that is the honest state,
                because gas leaves this same balance and we cannot quote it.
              */}
              <button
                className="text-accent-2 font-semibold disabled:opacity-40"
                disabled={!capacity.movable || capacity.max === null}
                onClick={() =>
                  capacity.movable &&
                  capacity.max !== null &&
                  setAmount(String(capacity.max))
                }
              >
                Max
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
            amount={amt}
            assetTicker={display(token.ticker)}
            sourceNativeTicker={display(sourceChain.nativeCurrency.symbol)}
            relayerFeeRate={relayerRate}
            minPdexForGas={AUTOSWAP_PDEX}
            pdexBalance={pdexBalance}
            // FALSE until the conversion exists (E12-S16). Wiring this to
            // `isDeposit` made the panel promise every first-time depositor
            // that a slice of their deposit becomes PDEX for gas - and nothing
            // implements that. The panel now tells them the truth instead: they
            // hold no PDEX, and here is what to do about it.
            //
            // One prop flips back the day the swap ships.
            autoGasEnabled={false}
          />

          <Button full size="lg" disabled={!canSubmit} onClick={() => onSubmit(amt, token, isDeposit)}>
            {submitting
              ? "Confirm in your wallet…"
              : amt > 0
                ? `${isDeposit ? "Bridge" : "Withdraw"} ${display(token.ticker)}`
                : "Enter an amount"}
          </Button>

          <p className="text-xs text-muted flex gap-2">
            <RiInformationLine className="w-4 h-4 shrink-0" />
            {/*
              UX learnings 7.8: when funds cross two hops to become usable, the
              first hop must NAME the second. "Your Polkadex balance" implied
              the funds would be tradable. They are not - bridging lands them in
              the funding account, and moving to trading is a separate step with
              its own extrinsic. Two testers filed that gap as a bug.
            */}
            {isDeposit
              ? "Arrives in your funding account in 2-3 mins after source-chain finality. To trade with it, move it to your trading balance."
              : "Arrives in your EVM wallet in 2-3 mins after source-chain finality."}
          </p>
        </Card>
      </ConnectGate>
    </Page>
  );
}

/** Config-only preview (default). No wallet stack mounted. */
function BridgeStaged() {
  const state = useFormState();
  const [evmConnected, setEvmConnected] = useState(false);
  return (
    <BridgeForm
      state={state}
      evmConnected={evmConnected}
      onConnectEvm={() => {
        setEvmConnected(true);
        toast.info("Set VITE_WALLETCONNECT_PROJECT_ID to enable real EVM wallet connect.");
      }}
      onSubmit={(amt, token, isDeposit) =>
        toast.info(
          `${isDeposit ? "Bridging" : "Withdrawing"} ${amt} ${display(token.ticker)} via Hyperbridge - enable execution to sign.`,
        )
      }
    />
  );
}

/** Real execution: EVM connect (Web3Modal) + live balance + on-chain submit. */
function BridgeLiveInner() {
  const state = useFormState();
  const { open } = useWeb3Modal();
  const { address: evmAddress, isConnected } = useAccount();
  const { data: walletClient } = useWalletClient();
  const { selectedAddresses } = useProfile();
  const polkadexAddress = selectedAddresses?.mainAddress;
  // Live PDEX balance. The fee panel needs it to tell the difference between
  // "you have gas", "we will convert some for you" and "this will not work
  // yet" - three answers that look identical without it.
  const { balance: pdexBalance } = useSubstrateNativeBalance(polkadexAddress);

  const [submitting, setSubmitting] = useState(false);
  const bridge = useBridgeProvider();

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

  const onSubmit = async (amt: number, token: BridgeTokenConfig, isDeposit: boolean) => {
    if (!polkadexAddress) {
      toast.error(`Connect your ${CHAIN.name} account first`);
      return;
    }
    if (!evmAddress) {
      toast.error("Connect an EVM wallet");
      open();
      return;
    }
    try {
      setSubmitting(true);
      if (isDeposit) {
        // transferTokens takes the wallet client and signer address explicitly
        // rather than resolving them internally. That is deliberate upstream:
        // the caller already knows which chain the user is connected to, and a
        // function that reaches for ambient wallet state signs with whatever
        // happens to be connected at the moment it runs.
        if (!walletClient || !evmAddress) {
          throw new Error("Connect an EVM wallet before bridging.");
        }
        await transferTokens({
          amount: amt,
          recipient: polkadexAddress,
          token,
          walletClient,
          address: evmAddress,
        });
        toast.success("Deposit submitted - funds reflect in 2-3 mins");
      } else {
        await transferSubstrateToEvm({
          amount: amt,
          recipient: evmAddress,
          senderAddress: polkadexAddress,
          decimals: token.decimals,
          assetId: token.chains.polkadex?.assetId ? Number(token.chains.polkadex.assetId) : undefined,
        });
        toast.success("Withdrawal submitted - funds reflect in 2-3 mins");
      }
    } catch (e) {
      toast.error("Bridge transfer failed", {
        description: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BridgeForm
      state={state}
      evmConnected={isConnected}
      evmLabel={evmAddress ? `${evmAddress.slice(0, 6)}…${evmAddress.slice(-4)}` : undefined}
      balance={bridge.selectedAssetBalance}
      // The gas question turns entirely on this number: Polkadex charges its
      // fee in PDEX, and a first-time bridger holds none.
      pdexBalance={pdexBalance}
      submitting={submitting}
      onConnectEvm={() => open()}
      onSubmit={onSubmit}
    />
  );
}

export function Bridge() {
  if (bridgeExecutionEnabled) {
    return (
      <BridgeWalletProvider>
        <BridgeProvider>
          <BridgeLiveInner />
        </BridgeProvider>
      </BridgeWalletProvider>
    );
  }
  return <BridgeStaged />;
}

function ChainBox({ role, name }: { role: string; name: string }) {
  return (
    <div className="bg-surface-2 border border-border rounded-xl px-3 py-2 min-w-0">
      <div className="text-[11px] text-muted">{role}</div>
      <div className="text-sm font-semibold truncate">{name}</div>
    </div>
  );
}

