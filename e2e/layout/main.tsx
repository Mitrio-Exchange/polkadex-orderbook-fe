import { KeyLockFixture } from "./key-lock";
import { DevicePermissions } from "../../src/components/account/DevicePermissions";
import { OrderRecovery } from "../../src/components/trading/OrderRecovery";
import { Transfer } from "../../src/pages/Transfer";
import { transferLink, WALLET } from "../../src/lib/routes/wallet";
import { MOVE_FUNDS } from "../../src/copy/moveFunds";
import { TransferForm } from "../../src/components/wallet/TransferForm";
import { Deposit } from "../../src/pages/Deposit";
import { RpcUnavailable } from "../../src/components/common/RpcUnavailable";
import { Faucet } from "../../src/pages/Faucet";
import { PriceChart } from "../../src/components/trading/PriceChart";
import { CancelOrderButton } from "../../src/components/trading/CancelOrderButton";
import { AllMarketsCancel } from "../../src/components/trading/AllMarketsCancel";
import { CancelAllOrdersButton } from "../../src/components/trading/CancelAllOrdersButton";
import { AdvancedOrderReview } from "../../src/components/trading/AdvancedOrderReview";
import { captureOrder } from "../../src/lib/trade/advancedReview";
import type { Market } from "../../src/core/utils/orderbookService";
import { OrderbookSide } from "../../src/components/trading/OrderbookSide";
import { DeviceSetup } from "../../src/features/connect/DeviceSetup";
import { Modal } from "../../src/ui";
import { Result, Review } from "../../src/features/simpleTrade/SimpleTrade";
import { Sheet } from "../../src/ui/Sheet";
import { TransferRangeDetails } from "../../src/components/wallet/TransferRangeDetails";
import { RecentTransferDetails } from "../../src/components/wallet/RecentTransferDetails";
import React from "react";
import { createRoot } from "react-dom/client";
import { legalRoutes } from "../../src/pages/legalRoutes";
import { BrowserRouter, MemoryRouter, Route, Routes } from "react-router-dom";
import { Header } from "../../src/components/layout/Header";
import { WaitingTrades } from "../../src/features/simpleTrade/WaitingTrades";
import { PastOrderLookup } from "../../src/features/simpleTrade/PastOrderLookup";
import { Markets } from "../../src/pages/Markets";
import { Trade } from "../../src/pages/Trade";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { IndexedOrderExport, IndexedTradeExport } from "../../src/components/wallet/IndexedHistoryExport";
import { ReconciledOrderCsv } from "../../src/components/wallet/OrderCsv";
import { IndexedTradeList } from "../../src/components/wallet/IndexedTradeList";
import { venueService } from "../../src/core/utils/orderbookService/venue/service";
import { HISTORY } from "../../src/copy/history";
import orderFixture from "../../src/lib/indexer/fixtures/myOrders.json";
import tradeFixture from "../../src/lib/indexer/fixtures/myTrades.page1.json";
import health from "../../src/lib/indexer/fixtures/health.json";
import { Wallet } from "../../src/pages/Wallet";
import { Help } from "../../src/pages/Help";
import { HelpLink } from "../../src/components/common/HelpLink";
import { LegalLinks } from "../../src/components/common/LegalLinks";
import "../../src/index.css";

const params = new URLSearchParams(location.search);
const textSize = params.get("text") ?? "100";
document.documentElement.style.fontSize = `${textSize}%`;

function ReviewFixture() {
  const interactive = params.has("activate");
  const side = params.get("review") === "sell" ? "sell" : "buy";
  const [open, setOpen] = React.useState(!interactive);
  const [count, setCount] = React.useState(0);
  const close = () => setOpen(false);
  return <>
    {interactive && <>
      <button className="self-start" onClick={() => setOpen(true)}>{side === "buy" ? "Buy" : "Sell"}</button>
      <output data-confirmations>{count}</output>
    </>}
    <Sheet open={open} label="Review trade" onClose={interactive ? close : undefined}>
      <Review fundedBalance={params.has("funded") ? "123456789.123456 VQ" : undefined}
        side={side}
        coins={{ base: "Unit", quote: "VQ", basePlaces: 6, quotePlaces: 6 }}
        quote={{ kind: "ok", qty: "123456789.123456", limitPrice: "1", avgPrice: "1",
          pay: "123456789.123456", payMax: "123456789.123456", get: "123456789.123455",
          fee: "0.000001", fillable: null, dust: null }}
        readiness={{ state: "open", ready: true, checking: false, canSubmit: () => true, refresh: () => {} }}
        deviceProblem={null} fromNode={false} unlocking={false}
        onCheckFunds={() => {}} onConfirm={() => setCount(n => n + 1)} onBack={close} />
    </Sheet>
  </>;
}

const trade = tradeFixture.data.venueTrades.nodes[1];
const tradeDate = new Date(Number(params.get("date") ?? trade.tsMs));
if (params.has("signed")) {
  // Playwright supplies the finalized storage response. The wallet reads and verifies the archive itself.
  venueService().tradeSnapshotPage = async () => (await fetch("/layout-record-list")).json();
  venueService().tradeSnapshotAnchor = async target => {
    const query = params.has("splitOrder") ? "?id=" + encodeURIComponent(target.snapshotId) : "";
    return (await fetch("/layout-network-record" + query)).json();
  };
}
const order = orderFixture.data.venueOrders.nodes[0];
const orderDate = new Date(Number(params.get("date") ?? order.tsMs));

function historySource(kind: "trades" | "orders", date: Date) {
  if (params.has("recentOnly")) return { exchange: { hasRows: false, checkedAt: date.getTime(), coverage: HISTORY.coverage[kind] } };
  return { url: kind === "orders" ? "/layout-order-index" : "/layout-trade-index" };
}

const inSheet = params.get("transferCoin") === "sheet";
const fixedCoin = inSheet || params.get("transferCoin") === "fixed";
const transferForm = (
  <TransferForm mainAddress="fixture-wallet-address" sendToWallet={!fixedCoin}
    onFundingBusy={fixedCoin ? () => {} : undefined}
    draft={fixedCoin ? {
      version: 1, mainAddress: "fixture-wallet-address", genesisHash: "fixture", venueId: 0,
      pallet: "VenueSettlement", assetId: "local:340282366920938463463374607431768211455", amount: inSheet ? "0.0123" : null,
    } : null} />
);
const transferRoute = params.get("transferCoin") === "unconfirmed" ? WALLET.withdraw
  : params.get("transferCoin") === "available" ? transferLink("to-trading", "native") : null;
// Host the public documents at ordinary paths without mounting live providers.
if (params.has("legal")) {
  document.documentElement.dataset.theme = localStorage.getItem("nova-theme") ?? "dark";
  history.replaceState(null, "", "/terms");
}
createRoot(document.getElementById("root")!).render(
  params.has("legal") ? <BrowserRouter><React.Suspense fallback={null}>
    <Routes>{legalRoutes()}</Routes>
  </React.Suspense></BrowserRouter> : <MemoryRouter initialEntries={[transferRoute ?? (params.has("addFunds") ? "/wallet/deposit" : params.has("funds") ? "/wallet" : params.has("help") ? `/help?topic=${params.get("help")}` : "/trading/UnitVQ?view=simple")]}>
    {params.has("startupFailure") ? <RpcUnavailable /> : params.has("help") ? <><Help ipfs={false} />
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-2"><LegalLinks /><HelpLink /></footer></>
    : <div className="flex flex-col min-h-screen">
      <Header onOpenSettings={() => {}} onOpenMobileNav={() => {}} />
      <main className="flex-1 flex flex-col">
        {transferRoute ? <Transfer /> : inSheet ? (
          <Sheet open label={MOVE_FUNDS.addTitle}>
            <div className="simple-funding flex flex-col gap-3 max-h-[75dvh] overflow-y-auto overscroll-contain [overflow-wrap:anywhere]">
              <h2 className="text-xl font-bold">{MOVE_FUNDS.addTitle}</h2>
              {transferForm}
            </div>
          </Sheet>
        ) : params.has("transferCoin") ? (
          <div className="w-full max-w-lg mx-auto px-4 py-6">{transferForm}</div>
        ) : params.has("keyLock") ? <KeyLockFixture /> : params.has("testCoins") ? <Faucet /> : params.has("priceChart") ? <div className="p-3"><PriceChart marketName="PDEX/USDT" /></div> : params.has("marketsList") ? <Markets /> : params.has("singleCancel") ? (
          <div className="px-3">
            {["61", "62"].map(orderId => (
              <div key={orderId} className="flex justify-between items-center gap-2 py-2">
                <span>Unit/VQ</span>
                <span style={params.has("singlePending") ? { width: 64, minWidth: 0 } : undefined}>
                  <CancelOrderButton order={{ orderId, market: "native-local:7", status: "OPEN" }} />
                </span>
              </div>
            ))}
          </div>
        ) : params.has("allMarketsCancel") ? (
          <div className="flex flex-wrap px-3"><AllMarketsCancel count={3} /></div>
        ) : params.has("marketCancel") ? (
          <div className="flex flex-wrap px-3">
            <CancelAllOrdersButton orders={[{ orderId: "61", status: "OPEN", market: "native-local:7" }]}
              market="native-local:7" marketLabel={params.has("longMarket") ? "LONGASSETNAME/LONGQUOTENAME" : "Unit/VQ"} />
          </div>
        ) : params.has("advancedReview") ? (
          <AdvancedOrderReview review={captureOrder({
            id: "a-b", baseAsset: { id: "a", ticker: "Unit", decimal: 2 }, quoteAsset: { id: "b", ticker: "VQ", decimal: 2 },
            orderTerms: { lot: "25", tick: "1", minNotional: "100" }, makerFeeBps: 10, takerFeeBps: 20,
          } as Market, { amount: "9007199254740993.25", price: "2", type: "LIMIT",
            side: params.has("sell") ? "Ask" : "Bid", expiry: "1h" }, null, Date.now())!}
            stale={params.has("stale")} busy={false} blocked={null} canRefresh
            readiness={{ state: "open", ready: true, checking: false, canSubmit: () => true, refresh: () => {} }}
            onConfirm={() => {}} onRefresh={() => {}} onBack={() => {}} />
        ) : params.has("bookRows") ? (
          <div className="w-full max-w-[280px]">
            {(["down", "up"] as const).map(tone => (
              <OrderbookSide key={tone} tone={tone} quoteTicker="VQ" pricePlaces={2} sizePlaces={4}
                rows={Array.from({ length: 12 }, (_, index) => index === 0
                  ? ["9007199254740993.02", "12345678901234567890.1234"]
                  : [String(12 - index), "1"])}
                onPick={() => {}} />
            ))}
          </div>
        ) : params.has("permissions") ? (
          <div className="p-4">
            <DevicePermissions keyLabel="Device 2" assets={[]} dailyWindow="7200" block="1000"
              scope={{ markets: ["native_local:18446744073709551615"], perOrder: "340282366920938463463374607431768211455",
                rolling: params.get("permissions") === "expired" ? "12345" : null,
                expiresAt: params.get("permissions") === "expired" ? "1000" : "18446744073709551615" }} />
          </div>
        ) : params.has("setup") ? (
          <Modal open title="Connect wallet" onClose={() => {}}>
            <DeviceSetup markets={[{ id: "native-local:7", name: "Unit/VQ",
              quoteAsset: { id: "local:7", ticker: "VQ", decimal: 6 } }] as never}
              facts={{ block: 1000, dailyWindow: 7200, blockTimeMs: 12000, registered: false,
                sponsorEligible: true, deposit: "1000" }} native={{ symbol: "Unit", decimals: 12 }}
              sponsorEnabled quote="local:7" onEstimate={async () => "1000"} onBack={() => {}}
              onConfirm={async () => { throw new Error("Layout fixtures cannot submit transactions"); }} />
          </Modal>
        ) : params.has("review") ? (
          <ReviewFixture />
        ) : params.has("result") ? (
          <Sheet open label="Trade result">
            <Result side="buy" coins={{ base: "Unit", quote: "VQ", basePlaces: 6, quotePlaces: 6 }}
              result={params.get("result") === "traded"
                ? { outcome: "all", base: "2", quote: "4", fee: "0.1", feeIn: "base" } as never
                : { error: { kind: params.get("result") === "lost" ? "network" : "rejected",
                reason: params.get("result"), message: "" } }}
              onDone={() => {}} onAgain={() => {}} />
          </Sheet>
        ) : params.has("recoverOrder") ? (
          <>
            <button id="resume-market">Resume market</button>
            <OrderRecovery onEmpty={() => document.getElementById("resume-market")?.focus()} />
          </>
        ) : params.has("follow") ? (
          <QueryClientProvider client={new QueryClient()}>
            <WaitingTrades marketId="native-local:1" base="Unit" quote="Q" />
          </QueryClientProvider>
        ) : params.has("waitingOutcome") ? (
          <QueryClientProvider client={new QueryClient()}>
            <PastOrderLookup url="/layout-order-index" genesis={health.data._metadata.genesisHash}
              account={params.get("account") ?? order.account} market="native_local:1" />
          </QueryClientProvider>
        ) : params.has("trades") ? (
          <QueryClientProvider client={new QueryClient()}>
            <IndexedTradeExport {...historySource("trades", tradeDate)} genesis={health.data._metadata.genesisHash}
              account={params.get("account") ?? trade.maker} from={tradeDate} through={tradeDate}
              renderHistory={(rows, index, snapshotScope) => rows && index && <IndexedTradeList rows={rows} snapshotScope={snapshotScope}
                csvRange={{ index, exchangeTime: tradeDate.toISOString(), exchangeCoverage: HISTORY.coverage.trades }} />} />
          </QueryClientProvider>
        ) : params.has("indexOnly") ? (
          <TransferRangeDetails scope={{ account: order.account, genesis: health.data._metadata.genesisHash, indexOnly: true }}
            tab={params.has("deposits") ? "deposits" : "withdrawals"} range={{ dateFrom: orderDate, dateTo: orderDate }}
            pageRead={{ readAt: orderDate.getTime(), height: "4840", target: "4842", gap: 2n }} hasUndated={false} />
        ) : params.has("deposits") || params.has("withdrawals") ? (
          <RecentTransferDetails items={[]} tab={params.has("deposits") ? "deposits" : "withdrawals"}
            range={{ dateFrom: orderDate, dateTo: orderDate }} account={order.account}
            checkedAt={orderDate.getTime()} genesis={health.data._metadata.genesisHash} indexGap={HISTORY.indexNotRead} />
        ) : params.has("orders") ? (
          <QueryClientProvider client={new QueryClient()}>
            <IndexedOrderExport {...historySource("orders", orderDate)} genesis={health.data._metadata.genesisHash}
              account={params.get("account") ?? order.account} from={orderDate} through={orderDate}
              renderDownload={(indexed, index) => <ReconciledOrderCsv indexed={indexed} recent={[]} index={index}
                exchangeTime={orderDate.toISOString()} exchangeCoverage={HISTORY.coverage.orders} />} />
          </QueryClientProvider>
        ) : params.has("header") ? (
          <div style={{ height: 3000 }} />
        ) : (
          <Routes>
            <Route path="/wallet/deposit" element={<Deposit />} />
            <Route path="/wallet" element={<Wallet />} />
            <Route path="/trading/:id" element={<Trade />} />
          </Routes>
        )}
      </main>
    </div>}
  </MemoryRouter>,
);
