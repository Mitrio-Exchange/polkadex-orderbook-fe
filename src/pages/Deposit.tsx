import { useProfile } from "@orderbook/core/providers/user/profile";
import { useLocation, Link } from "react-router-dom";
import { RiGlobalLine, RiWallet3Line, RiFileCopyLine } from "@remixicon/react";
import { toast } from "sonner";

import { Page, PageTitle, ConnectGate } from "./_shared";
import { Card, Button } from "@/ui";
import { copy as copyText, trunc } from "@/lib/format";
import { WALLET, transferLink } from "@/lib/routes/wallet";
import { CHAIN } from "@/config/brand";

/**
 * Deposit and Withdraw: one question, then the right route.
 *
 * WHAT THESE SCREENS USED TO BE
 * Both rendered the same component, and that component performed
 * `ocex.deposit` / `useWithdraw` - the internal funding-to-trading transfer.
 * So "Deposit" moved money that was already on Polkadex, and "Withdraw" moved
 * it two inches back. Neither did what an exchange user means by the word, and
 * there was no screen at all for the thing they do mean.
 *
 * The real transfer now lives at `/wallet/transfer`. These screens answer the
 * question that actually routes someone correctly, which the funds proposal
 * argues for in section 4: ask where the funds are now, rather than asking the
 * user to classify the operation. Classifying it requires understanding the
 * distinction we are trying to spare them.
 *
 * The only way in or out of Polkadex is the bridge.
 */
export function Deposit() {
  const { pathname } = useLocation();
  const leaving = pathname.includes("withdraw");

  return (
    <Page className="max-w-lg">
      <PageTitle
        title={leaving ? "Withdraw" : "Deposit"}
        subtitle={
          leaving
            ? `Send funds from ${CHAIN.name} to another chain.`
            : `Bring funds onto ${CHAIN.name}.`
        }
      />
      <ConnectGate label={leaving ? "Connect to withdraw" : "Connect to deposit"}>
        {leaving ? <WithdrawChoices /> : <DepositChoices />}
      </ConnectGate>
    </Page>
  );
}

function DepositChoices() {
  const { selectedAddresses } = useProfile();
  const address = selectedAddresses?.mainAddress ?? "";

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">Where are your funds now?</p>

      <Link to={WALLET.bridge}>
        <Card className="p-4 flex items-center gap-3 hover:border-accent transition">
          <RiGlobalLine className="w-5 h-5 text-accent-2 shrink-0" />
          <div className="flex-1">
            <div className="font-semibold text-sm">On another chain</div>
            <div className="text-xs text-muted">
              Ethereum and other supported chains. Bridge them across.
            </div>
          </div>
          <span className="text-muted">›</span>
        </Card>
      </Link>

      <Card className="p-4 flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <RiWallet3Line className="w-5 h-5 text-accent-2 shrink-0" />
          <div className="flex-1">
            <div className="font-semibold text-sm">Already on {CHAIN.name}</div>
            <div className="text-xs text-muted">
              Send them to your funding account address.
            </div>
          </div>
        </div>
        {/*
          One address, named for what it is. The trading account address is
          never a deposit destination and is deliberately not shown here.
        */}
        <div className="flex items-center gap-2 bg-surface-2 border border-border rounded-xl p-3">
          <span className="mono text-xs flex-1 break-all">{address || "-"}</span>
          <button
            onClick={async () =>
              (await copyText(address)) && toast.success("Funding address copied")
            }
            className="text-muted hover:text-text shrink-0"
            aria-label="Copy funding address"
          >
            <RiFileCopyLine className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-muted">
          Funds arrive in your funding account. To trade with them,{" "}
          <Link to={transferLink("to-trading")} className="text-accent-2 font-semibold">
            move them to trading
          </Link>
          .
        </p>
      </Card>
    </div>
  );
}

function WithdrawChoices() {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        {/* Stated in order, because doing them out of order fails with an
            error about a balance the user believes they have. */}
        Withdrawing takes two steps. Funds must be in your funding account
        before they can leave {CHAIN.name}.
      </p>

      <Card className="p-4 flex items-center gap-3">
        <span className="w-6 h-6 rounded-full bg-surface-2 grid place-items-center text-xs shrink-0">
          1
        </span>
        <div className="flex-1">
          <div className="font-semibold text-sm">Move to your funding account</div>
          <div className="text-xs text-muted">
            From your trading balance. Stays on {CHAIN.name}.
          </div>
        </div>
        <Link to={transferLink("to-funding")}>
          <Button size="sm" variant="secondary">Move</Button>
        </Link>
      </Card>

      <Card className="p-4 flex items-center gap-3">
        <span className="w-6 h-6 rounded-full bg-surface-2 grid place-items-center text-xs shrink-0">
          2
        </span>
        <div className="flex-1">
          <div className="font-semibold text-sm">Bridge to another chain</div>
          <div className="text-xs text-muted">
            This is the step that takes funds off {CHAIN.name}.
          </div>
        </div>
        <Link to={WALLET.bridge}>
          <Button size="sm" variant="secondary">Bridge</Button>
        </Link>
      </Card>
    </div>
  );
}
