import { useProfile } from "@orderbook/core/providers/user/profile";
import { useLocation, Link } from "react-router-dom";
import { RiGlobalLine, RiWallet3Line, RiFileCopyLine } from "@remixicon/react";
import { toast } from "sonner";

import { Page, PageTitle, ConnectGate } from "./_shared";
import { Card } from "@/ui";
import { copy as copyText, trunc } from "@/lib/format";
import { WALLET, transferLink } from "@/lib/routes/wallet";
import { CHAIN } from "@/config/brand";
import { useOrderbookService } from "@orderbook/core/providers/public/orderbookServiceProvider/useOrderbookService";
import { ADD_FUNDS as T } from "@/copy/addFunds";
import { exactFundingAmount, fundingContext, fundingState, readFundingDraft } from "@/lib/wallet/fundingDraft";
import { venueConfig } from "@/config/venue";
import { amountText } from "@/lib/trade/display";

export function Deposit() {
  return (
    <Page className="max-w-lg">
      <PageTitle title={T.title} subtitle={T.subtitle} />
      <ConnectGate label={T.connect}>
        <DepositChoices />
      </ConnectGate>
    </Page>
  );
}

function DepositChoices() {
  const { selectedAddresses } = useProfile();
  const address = selectedAddresses?.mainAddress ?? "";
  const location = useLocation();
  const context = fundingContext(address, venueConfig.ok ? venueConfig.config : null);
  const draft = readFundingDraft(location.state, context);
  const { assets } = useOrderbookService();
  const requestedAsset = draft?.assetId ?? new URLSearchParams(location.search).get("asset") ?? undefined;
  const asset = assets.find((a) => a.id === requestedAsset);
  const state = draft ? fundingState(context, draft.assetId, draft.amount) : undefined;
  const toTrading = transferLink("to-trading", requestedAsset);

  return (
    <div className="flex flex-col gap-3">
      {draft?.amount && asset && exactFundingAmount(draft.amount, asset.decimal) && <p className="text-sm">{T.suggestion(amountText(draft.amount, asset.decimal, "up"), asset.ticker)}</p>}
      {location.state?.addFunds && !draft && <p role="status" className="text-sm text-muted">{T.ignored}</p>}
      <p className="text-sm text-muted">{T.where}</p>

      <Link to={toTrading} state={state}>
        <Card className="p-4 flex items-center gap-3 hover:border-accent transition">
          <RiWallet3Line className="w-5 h-5 text-accent-2 shrink-0" />
          <div className="flex-1">
            <div className="font-semibold text-sm">{T.inWallet}</div>
            <div className="text-xs text-muted">{T.inWalletDetail}</div>
          </div>
          <span className="text-muted">›</span>
        </Card>
      </Link>

      <Link to={WALLET.bridge} state={state}>
        <Card className="p-4 flex items-center gap-3 hover:border-accent transition">
          <RiGlobalLine className="w-5 h-5 text-accent-2 shrink-0" />
          <div className="flex-1">
            <div className="font-semibold text-sm">{T.anotherNetwork}</div>
            <div className="text-xs text-muted">
              {T.anotherNetworkDetail}
            </div>
          </div>
          <span className="text-muted">›</span>
        </Card>
      </Link>

      <Card className="p-4 flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <RiWallet3Line className="w-5 h-5 text-accent-2 shrink-0" />
          <div className="flex-1">
            <div className="font-semibold text-sm">{T.otherWallet}</div>
            <div className="text-xs text-muted">
              {T.otherWalletDetail(CHAIN.name)}
            </div>
          </div>
        </div>
        {/*
          One address, named for what it is. The trading account address is
          never a deposit destination and is deliberately not shown here.
        */}
        {/*
          An unknown address is said in words, with nothing to copy. It showed
          "-" beside a live Copy button that copied an empty string (review
          2026-11-18, 3.4 U6), which a user then pastes as a destination.
        */}
        {address.trim() ? (
          <div className="flex items-center gap-2 bg-surface-2 border border-border rounded-xl p-3">
            <span className="mono text-xs flex-1 break-all">{address}</span>
            <button
              onClick={async () =>
                (await copyText(address)) && toast.success(T.copied)
              }
              className="text-muted hover:text-text shrink-0"
              aria-label={T.copyAddress}
            >
              <RiFileCopyLine className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <p role="status" className="text-xs text-muted bg-surface-2 border border-border rounded-xl p-3">
            {T.addressUnknown}
          </p>
        )}
        <p className="text-xs text-muted">
          {T.afterArrival}{" "}
          <Link to={toTrading} state={state} className="text-accent-2 font-semibold">
            {T.toTrading}
          </Link>
          .
        </p>
      </Card>
      <p className="text-xs text-muted">{T.notTrade}</p>
    </div>
  );
}
