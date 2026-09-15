import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useFunds, useDeposit, useWithdraw } from "@orderbook/core/hooks";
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
import { maxMovable, transferCapacity } from "@/lib/wallet/capacity";
import { useSigningGate } from "@/lib/account/useSigningGate";
import { UnlockModal } from "@/components/account/UnlockModal";
import { UNKNOWN_FIGURE } from "@/lib/trading/tickerDisplay";
import { displaySymbol } from "@/lib/chain/displaySymbol";
import { CHAIN } from "@/config/brand";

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
    fee, and on PDEX nothing for the 1 PDEX the chain requires an account to
    hold. The chain would then reject it, or reap the account.

    `transferCapacity` owns the rule, names whichever limit bound, and states
    the number that would work.

    THE FEE HERE IS A CONSTANT, AND THAT IS A KNOWN SHORTCUT.

    Learnings 5.11's third rule is about exactly this: OFE validated with a
    hardcoded `ESTIMATED_FEE = 0.02` while its confirmation modal used the real
    quoted fee, and the two disagreed. I used the same number.

    Two things make it tolerable for now and neither makes it right. Only ONE
    component reads it, so there is nothing for it to disagree with yet; and it
    is conservative, so it can only ever understate how much is movable, never
    overstate it. The moment a second surface needs a fee, this must become the
    quote.

    MM CAN quote it: `useTransactionFee` takes an `extrinsicFn` and prices the
    real extrinsic. Wiring it means building the ocex extrinsic in the form
    purely to price it, which is a real change to a money path - tracked as
    E17-S13 rather than done hastily.

    If the real fee ever exceeds this constant, the direction of the error
    reverses and it starts overstating capacity. That is the failure to watch.
  */
  const FEE_ESTIMATE_PDEX = 0.02;

  // Compared against the WIRE id, not the displayed symbol. This is a lookup,
  // not a label.
  const nativeRow = rows.find((r) => r.ticker === CHAIN.nativeAssetId);
  const capacity = row
    ? transferCapacity({
        isNative: row.ticker === CHAIN.nativeAssetId,
        sourceBalance: available,
        nativeBalance: nativeRow?.funding ?? null,
        fee: FEE_ESTIMATE_PDEX,
        spendingFromFunding: direction === "to-trading",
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
    ticker: displaySymbol(row?.ticker),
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
          await withdraw.mutateAsync({ asset: row.id, amount: readiness.amount } as never);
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
              {displaySymbol(r.ticker)}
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
                const m = maxMovable({
                  isNative: row.ticker === CHAIN.nativeAssetId,
                  sourceBalance: available,
                  nativeBalance: nativeRow?.funding ?? null,
                  fee: FEE_ESTIMATE_PDEX,
                  spendingFromFunding: direction === "to-trading",
                });
                if (m !== null) setAmount(String(m));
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
