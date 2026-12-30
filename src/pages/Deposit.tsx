import { useProfile } from "@orderbook/core/providers/user/profile";
import { useLocation, Link } from "react-router-dom";
import { RiGlobalLine, RiWallet3Line, RiFileCopyLine } from "@remixicon/react";
import { useId, useState } from "react";

import { Page, PageTitle, ConnectGate } from "./_shared";
import { Card } from "@/ui";
import { copy as copyText } from "@/lib/format";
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

      <Link to={toTrading} state={state} className="trade-focus">
        <Card className="p-4 flex items-center gap-3 hover:border-accent transition">
          <RiWallet3Line className="w-5 h-5 text-muted shrink-0" />
          <div className="flex-1">
            <div className="font-semibold text-sm text-text underline">{T.inWallet}</div>
            <div className="text-xs text-muted">{T.inWalletDetail}</div>
          </div>
          <span className="text-muted">›</span>
        </Card>
      </Link>

      <Link to={WALLET.bridge} state={state} className="trade-focus">
        <Card className="p-4 flex items-center gap-3 hover:border-accent transition">
          <RiGlobalLine className="w-5 h-5 text-muted shrink-0" />
          <div className="flex-1">
            <div className="font-semibold text-sm text-text underline">{T.anotherNetwork}</div>
            <div className="text-xs text-muted">
              {T.anotherNetworkDetail}
            </div>
          </div>
          <span className="text-muted">›</span>
        </Card>
      </Link>

      <Card className="p-4 flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <RiWallet3Line className="w-5 h-5 text-muted shrink-0" />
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
          <ReceivingAddress key={address} address={address} />
        ) : (
          <p role="status" className="text-xs text-muted bg-surface-2 border border-border rounded-xl p-3">
            {T.addressUnknown}
          </p>
        )}
        <p className="text-xs text-muted">{T.afterArrival}</p>
        <Link to={toTrading} state={state} className="inline-flex items-center self-start min-h-[44px] text-xs text-text underline trade-focus font-semibold">
          {T.toTrading}
        </Link>
      </Card>
      <p className="text-xs text-muted">{T.notTrade}</p>
    </div>
  );
}

function ReceivingAddress({ address }: { address: string }) {
  const addressId = useId();
  const errorId = useId();
  const [result, setResult] = useState<"idle" | "pending" | "copied" | "failed">("idle");
  const busy = result === "pending";

  async function copyAddress() {
    if (busy) return;
    setResult("pending");
    setResult(await copyText(address) ? "copied" : "failed");
  }

  return (
    <div className="bg-surface-2 border border-border rounded-xl p-3">
      <div className="flex items-center gap-2">
        <span id={addressId} className="mono text-xs flex-1 min-w-0 break-all select-all">{address}</span>
        <button
          type="button"
          onClick={copyAddress}
          className="grid place-items-center min-w-[44px] min-h-[44px] text-muted hover:text-text shrink-0"
          aria-label={T.copyAddress}
          aria-describedby={result === "failed" ? `${addressId} ${errorId}` : addressId}
          aria-busy={busy}
          aria-disabled={busy}
        >
          <RiFileCopyLine className="w-4 h-4" />
        </button>
      </div>
      <p role="status" className="text-xs text-muted">{result === "copied" ? T.copied : null}</p>
      {result === "failed" && <p id={errorId} role="alert" className="text-xs text-failure">{T.copyFailed}</p>}
    </div>
  );
}
