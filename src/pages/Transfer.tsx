import { useRef } from "react";
import { useLocation, useMatch, useSearchParams } from "react-router-dom";
import { useProfile } from "@orderbook/core/providers/user/profile";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import { TransferForm } from "@/components/wallet/TransferForm";
import { venueConfig } from "@/config/venue";
import { SEND_TO_WALLET } from "@/copy/sendToWallet";
import { WALLET } from "@/lib/routes/wallet";
import { MOVE_FUNDS as M } from "@/copy/moveFunds";
import { TRANSFER_PROGRESS as P } from "@/copy/transferProgress";
import { fundingContext, readFundingDraft } from "@/lib/wallet/fundingDraft";
import { parseDirection } from "@/lib/wallet/transfer";
import { Page, PageTitle, ConnectGate } from "./_shared";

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
  // The form resets on navigation. Carry only the explicit focus request across that reset.
  const directionFocus = useRef<string | null>(null);
  const { selectedAddresses: { mainAddress } } = useProfile();
  const context = fundingContext(mainAddress, venueConfig.ok ? venueConfig.config : null);
  const sendToWallet = !!useMatch(WALLET.withdraw);
  const draft = sendToWallet ? null : readFundingDraft(location.state, context);
  const [params] = useSearchParams();
  const adding = !sendToWallet && parseDirection(params.get("direction")) === "to-trading";
  return (
    <Page className="max-w-lg max-sm:!px-[12px]">
      <PageTitle title={adding ? M.addTitle : M.sendTitle} subtitle={adding ? M.addSubtitle : M.sendSubtitle} />
      <ConnectGate label={sendToWallet ? SEND_TO_WALLET.connect : M.connect}>
        <ErrorBoundary label={P.title} key={`${location.key}:${JSON.stringify(context)}:${mainAddress}`}>
          <TransferForm directionFocus={directionFocus} draft={draft} mainAddress={mainAddress} sendToWallet={sendToWallet}
            ignored={!sendToWallet && !!location.state?.addFunds && !draft} />
        </ErrorBoundary>
      </ConnectGate>
    </Page>
  );
}
