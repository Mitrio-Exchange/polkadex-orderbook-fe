import { useNavigate } from "react-router-dom";
import { RiArrowDownLine, RiArrowUpLine, RiInformationLine } from "@remixicon/react";

import { Page, PageTitle, ConnectGate } from "./_shared";
import { Card, Button } from "@/ui";
import { WALLET } from "@/lib/routes/wallet";

/**
 * In the redesigned one-account model, the funding<->trading transfer is handled
 * automatically by Deposit/Withdraw. This page keeps the capability discoverable for
 * users who want explicit control, but no longer makes it a required step.
 */
export function Transfer() {
  const navigate = useNavigate();
  return (
    <Page className="max-w-xl">
      <PageTitle title="Transfer" subtitle="Move funds between your wallet and tradable balance" />
      <ConnectGate label="Connect to transfer funds">
        <Card className="p-6 flex flex-col gap-4">
          <div className="flex gap-3 text-sm text-muted bg-surface-2 border border-border rounded-xl p-4">
            <RiInformationLine className="w-5 h-5 shrink-0 text-accent-2" />
            <span>
              Deposits now land directly in your tradable balance - you no longer need a
              separate transfer step before trading. Use the actions below for explicit moves.
            </span>
          </div>
          <div className="flex gap-3">
            <Button full size="lg" onClick={() => navigate(WALLET.deposit)}>
              <RiArrowDownLine className="w-4 h-4" /> Deposit to trading
            </Button>
            <Button full size="lg" variant="secondary" onClick={() => navigate(WALLET.withdraw)}>
              <RiArrowUpLine className="w-4 h-4" /> Withdraw to wallet
            </Button>
          </div>
        </Card>
      </ConnectGate>
    </Page>
  );
}
