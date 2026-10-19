import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useFunds, useDeposit, useWithdraw, useTransactionFee } from "@orderbook/core/hooks";
import { useNativeApi } from "@orderbook/core/providers/public/nativeApi";
import { existentialDeposit } from "@orderbook/core/utils/orderbookService/venue/chain";
import { useConnectWalletProvider } from "@orderbook/core/providers/user/connectWalletProvider";
import { RiArrowLeftRightLine, RiInformationLine } from "@remixicon/react";
import { toast } from "sonner";

import { Page, PageTitle, ConnectGate } from "./_shared";
import { Card, Button, Input, Field, Select, Segmented, Spinner } from "@/ui";
import { num } from "@/lib/format";
import { WALLET } from "@/lib/routes/wallet";
import { toAssetRow } from "@/lib/wallet/overview";
import {
  directionCopy,
  parseDirection,
  sourceBalance,
  transferReadiness,
  type Direction,
} from "@/lib/wallet/transfer";
import { describeAmountProblem } from "@/lib/amount/amountInput";
import { transferCapacity } from "@/lib/wallet/capacity";
import { transferFee, feeStatus } from "@/lib/wallet/feeQuote";
import { depositExtrinsic } from "@/lib/wallet/depositExtrinsic";
import { useSigningGate } from "@/lib/account/useSigningGate";
import { UnlockModal } from "@/components/account/UnlockModal";
import { UNKNOWN_FIGURE } from "@/lib/trading/tickerDisplay";
import { CHAIN } from "@/config/brand";
import { venueNative } from "@/config/venue";

/**
 * Move funds between the funding account and the trading balance.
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
  return (
    <Page className="max-w-lg">
      <PageTitle
        title="Transfer"
        subtitle={`Between your funding account and your trading balance. Neither direction leaves ${CHAIN.name}.`}
      />
      <ConnectGate label="Connect to move funds">
        <TransferForm />
      </ConnectGate>
    </Page>
  );
}

function TransferForm() {
  const [params, setParams] = useSearchParams();
  const direction = parseDirection(params.get("direction"));
  const copy = directionCopy(direction);

  const { balances, loading } = useFunds() as { balances?: unknown[]; loading?: boolean };
  const { localTradingAccounts, selectedWallet } = useConnectWalletProvider() as {
    localTradingAccounts?: unknown[];
    selectedWallet?: unknown;
  };
  const deposit = useDeposit();
  const withdraw = useWithdraw();
  const gate = useSigningGate();

  const rows = useMemo(
    () =>
      ((balances ?? []) as { asset?: unknown }[])
        .filter((b) => b?.asset)
        .map((b) => toAssetRow(b as never)),
    [balances]
  );

  const [assetId, setAssetId] = useState(params.get("asset") ?? "");
  const [amount, setAmount] = useState("");

  const row = rows.find((r) => r.id === assetId || r.ticker === assetId) ?? rows[0];
  const available = row
    ? sourceBalance(direction, { funding: row.funding, trading: row.trading })
    : null;

  /*
    THE CONSTRAINT THAT ACTUALLY BINDS (UX learnings 5.11).

    The first version of this form checked only `amount > balance`, so it would
    have let someone move their entire funding balance - leaving nothing for the
    fee, and on the native token nothing for the existential deposit the chain
    requires an account to hold. The chain would then reject it, or reap the
    account. That deposit is the runtime's own constant, read below.

    `transferCapacity` owns the rule, names whichever limit bound, and states
    the number that would work.

    THE FEE IS NOW QUOTED, NOT ASSUMED (E17-S13).

    This used to be `FEE_ESTIMATE_PDEX = 0.02` - the same number and the same
    mistake as learnings 5.11's third rule, which OFE shipped. Two things were
    wrong with it, and only one was the one being tracked.

    1. It was a guess. It is now `paymentInfo` on the real extrinsic, via
       `useTransactionFee`. When the quote is not available the fee is NULL, not
       a fallback constant: `transferCapacity` then offers no maximum and Max
       disables itself. A stale constant that stops being conservative announces
       nothing; a null propagates.

    2. IT WAS CHARGED IN BOTH DIRECTIONS, and only one of them is a
       transaction. `useWithdraw` signs a payload and posts it to the matching
       engine over GraphQL - no `api.tx`, no `signAndSend`. Reserving 0.02
       against trading -> funding took capacity away for a cost nobody charges.
       `transferFee` owns that asymmetry and is tested.

    The quote is priced on the deposit extrinsic at the FULL AVAILABLE BALANCE
    rather than the typed amount. Substrate fees are weight-and-length based, so
    the amount moves the figure by a rounding error at most, and quoting per
    keystroke would refetch on every character for no gain.
  */
  const { api } = useNativeApi();
  const senderAddress =
    (selectedWallet as { address?: string } | undefined)?.address ?? "";

  // The venue's native token by its asset id from configuration (api.md §2), never by a symbol;
  // what it must keep from the chain's constant, named by VENUE_NATIVE_SYMBOL. No usable settings
  // means no rows at all, so nothing here is shown without them.
  const nativeRow = rows.find((r) => r.id === venueNative?.id);
  const nativeSymbol = venueNative?.symbol ?? "";
  const existential = venueNative ? existentialDeposit(api, venueNative.decimals) : null;

  const quote = useTransactionFee({
    sender: senderAddress,
    extrinsicFn: useMemo(
      () => () =>
        depositExtrinsic({
          api: api as never,
          assetId: row?.id ?? "",
          amount: available ?? 0,
        }),
      [api, row?.id, available]
    ),
  });

  const fee = transferFee(direction, quote);

  const capacity = row
    ? transferCapacity({
        isNative: row.id === venueNative?.id,
        sourceBalance: available,
        nativeBalance: nativeRow?.funding ?? null,
        fee,
        spendingFromFunding: direction === "to-trading",
        existential,
        symbol: nativeSymbol,
      })
    : null;

  const readiness = transferReadiness({
    direction,
    raw: amount,
    balances: { funding: row?.funding ?? null, trading: row?.trading ?? null },
    assetSelected: !!row,
    hasTradingAccount: (localTradingAccounts ?? []).length > 0,
  });

  // The funding wallet signs the to-trading leg. Without it the extrinsic
  // throws at signing time, which is after the user has committed - the funds
  // proposal lists exactly this class as "detect before the button".
  const missingFundingWallet = direction === "to-trading" && !selectedWallet;

  const amountProblem = describeAmountProblem(amount, {
    balance: available,
    ticker: row?.ticker,
  });

  const busy = deposit.loading || withdraw.loading;

  const setDirection = (d: Direction) => {
    // Direction lives in the URL so the form is linkable and the back button
    // works, per the routes decision.
    const next = new URLSearchParams(params);
    next.set("direction", d);
    setParams(next, { replace: true });
    setAmount("");
  };

  const submit = async () => {
    if (!readiness.ok || !row) return;

    const run = async () => {
      try {
        if (direction === "to-trading") {
          // Signed by the extension, so no unlock gate - see signingGate.ts.
          // `account` is the EXTENSION account that signs this extrinsic - the
          // funding wallet. Passing undefined here would have thrown at signing
          // time, after the user committed.
          await deposit.mutateAsync({
            asset: { id: row.id } as never,
            amount: readiness.amount,
            account: selectedWallet as never,
          });
        } else {
          // The TEXT, not the number, and no `as never`: that cast is what hid
          // a Number reaching a String field on the server.
          await withdraw.mutateAsync({ asset: row.id, amount: readiness.text });
        }
        setAmount("");
        toast.success(copy.result);
      } catch (e) {
        // The engine's own words. "Insufficient balance" and "account is locked"
        // need different responses.
        toast.error("Transfer failed", {
          description: e instanceof Error ? e.message : undefined,
        });
      }
    };

    // Only the trading -> funding leg signs with the local key, so only it can
    // meet a locked account. Gating both would prompt for a password the other
    // direction never needs.
    if (direction === "to-funding") await gate.run(run);
    else await run();
  };

  return (
    <Card className="p-5 flex flex-col gap-4">
      <Segmented
        value={direction}
        onChange={(v) => setDirection(v as Direction)}
        items={[
          { value: "to-trading", label: "Funding to Trading" },
          { value: "to-funding", label: "Trading to Funding" },
        ]}
      />

      <div className="flex items-center justify-center gap-3 text-sm">
        <span className="font-semibold">{copy.from}</span>
        <RiArrowLeftRightLine className="w-4 h-4 text-muted" />
        <span className="font-semibold">{copy.to}</span>
      </div>

      <Field label="Asset">
        <Select value={row?.id ?? ""} onChange={(e) => setAssetId(e.target.value)}>
          {rows.length === 0 && <option value="">No assets</option>}
          {rows.map((r) => (
            <option key={r.id} value={r.id}>
              {r.ticker}
            </option>
          ))}
        </Select>
      </Field>

      {/*
        Said at the input, not at the confirmation. 5.11's second rule: the form
        knows everything needed to say "you cannot move anything" before the
        user types, and failing later turns a hint into a dead end.
      */}
      {capacity && !capacity.movable && (
        <p role="alert" className="text-xs text-down">
          {capacity.reason}
        </p>
      )}

      <Field
        label="Amount"
        hint={
          row
            ? `${copy.from}: ${available === null ? UNKNOWN_FIGURE : num(available, 6)} ${row.ticker}`
            : undefined
        }
      >
        <div className="flex gap-2">
          <Input
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            className="flex-1"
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
                // Reads the capacity already computed above rather than calling
                // maxMovable with its own copy of the inputs. That duplication
                // is the exact failure capacity.ts's header is about: two
                // components enforcing two versions of one chain rule is how
                // they come to disagree. It was harmless while both passed the
                // same constant and would NOT have been once one of them read a
                // live quote and the other did not.
                if (capacity?.movable && capacity.max !== null) {
                  setAmount(String(capacity.max));
                }
              }}
              disabled={!capacity?.movable || capacity.max === null}
            >
              Max
            </Button>
          )}
        </div>
      </Field>
      {amountProblem && (
        <p role="alert" className="text-[11px] text-down -mt-2">
          {amountProblem}
        </p>
      )}

      {/* WHY MAX IS UNAVAILABLE.
          A disabled control with no reason is the same defect as a spinner for
          a list that will never load: the screen knows something and does not
          say it. Only shown when the fee is the thing stopping us - if the
          capacity is blocked outright, `capacity.reason` above already names
          the constraint and this would be a second voice saying less. */}
      {capacity?.movable && capacity.max === null && available !== null && (
        <p className="text-xs text-muted">
          {feeStatus(quote) === "pending"
            ? "Working out the network fee, so the maximum is not available yet."
            : `The network fee could not be quoted, so there is no safe maximum to fill in. You can still enter an amount - leave a little ${nativeSymbol} spare for the fee.`}
        </p>
      )}

      {/* A precondition the amount field cannot express, named before the
          button rather than after the signature. */}
      {!readiness.ok && readiness.reason && (
        <p className="text-xs text-muted">{readiness.reason}</p>
      )}

      {missingFundingWallet && (
        <p className="text-xs text-muted">
          Choose a funding account in the connect menu before moving funds.
        </p>
      )}

      <Button
        full
        size="lg"
        onClick={submit}
        disabled={
          busy || !readiness.ok || missingFundingWallet || capacity?.movable === false
        }
      >
        {busy ? <Spinner className="w-4 h-4" /> : copy.action}
      </Button>

      {gate.blocked && (
        <p role="alert" className="text-xs text-down">
          {gate.blocked}
        </p>
      )}

      <div className="flex gap-2 text-xs text-muted border-t border-border pt-3">
        <RiInformationLine className="w-4 h-4 shrink-0 text-accent-2" />
        <span>
          {/* The sentence that stops someone thinking this is an exit. */}
          Both directions stay on {CHAIN.name}. To move funds to or from another
          chain, use{" "}
          <Link to={WALLET.bridge} className="text-accent-2 font-semibold">
            Bridge
          </Link>
          .
        </span>
      </div>

      <UnlockModal
        open={gate.unlockFor !== null}
        account={gate.pair}
        purpose="move funds to your funding account"
        onClose={gate.onDismiss}
        onUnlocked={gate.onUnlocked}
      />
    </Card>
  );
}
