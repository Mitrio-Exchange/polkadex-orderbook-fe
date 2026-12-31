import { Fragment, useState } from "react";
import { Link } from "react-router-dom";
import { useFunds } from "@orderbook/core/hooks";
import { useProfile } from "@orderbook/core/providers/user/profile";
import { EXIT_PATH } from "@/lib/routes/appPaths";
import { EXIT_RECOVERY } from "@/copy/exitRecovery";
import { Page, PageTitle, ConnectGate } from "./_shared";
import { Card } from "@/ui";
import { TRADE, WALLET, transferLink } from "@/lib/routes/wallet";
import { isZeroRow, toAssetRow, type ReadState } from "@/lib/wallet/overview";
import { UNKNOWN_FIGURE } from "@/lib/trading/tickerDisplay";
import { displaySymbol } from "@/lib/chain/displaySymbol";
import { SEND_TO_WALLET } from "@/copy/sendToWallet";
import { FUNDS as T } from "@/copy/funds";
import { HISTORY_TAB, historyLink } from "@/lib/routes/history";

export function Wallet() {
  return (
    <Page className="max-w-5xl min-w-0 max-sm:!px-[12px] [overflow-wrap:anywhere]">
      {/*
        History lives inside Funds (docs/UX.md 1, PRODUCT.md D3), so its link
        sits in the title row. It opens the withdrawals tab, where coins sent
        to the wallet are collected (review of sprint 2); the tab's own label
        is History v2, sprint 7.
      */}
      <PageTitle
        title={T.title}
        subtitle={T.subtitle}
        right={
          <Link to={historyLink(HISTORY_TAB.withdrawals)} className="text-sm text-text underline trade-focus font-semibold">
            {T.history}
          </Link>
        }
      />
      <Link to={EXIT_PATH} className="mb-3 self-start text-sm text-text underline trade-focus">{EXIT_RECOVERY.title}</Link>
      <ConnectGate label={T.connect}>
        <WalletOverview />
      </ConnectGate>
    </Page>
  );
}

function readMessage(state: ReadState, cached: boolean) {
  if (state === "stale") return T.stale;
  if (state === "loading") return T.checking;
  if (state === "failed") return cached ? T.notRefreshed : T.failed;
  return null;
}

// Use the exact display string for reading, selecting and copying. The
// integer groups run from the right and the fraction groups from the left.
// Keep the point with the first fractional digits and the suffix untouched.
function groupedBalance(text: string) {
  const match = /^(\d+)(?:\.(\d+))?(?= |$)/.exec(text);
  if (!match) return text;
  const [amount, whole, fraction] = match;
  const first = whole.length % 3 || 3;
  const groups = [whole.slice(0, first)];
  for (let i = first; i < whole.length; i += 3) groups.push(whole.slice(i, i + 3));
  if (fraction) {
    groups.push("." + fraction.slice(0, 3));
    for (let i = 3; i < fraction.length; i += 3) groups.push(fraction.slice(i, i + 3));
  }
  groups[groups.length - 1] += text.slice(amount.length);
  return groups.map((group, i) => (
    <Fragment key={i}>
      {i > 0 && !group.startsWith(".") && <span aria-hidden="true" className="mr-[0.125em]" />}
      {i > 0 && <wbr style={{ display: "inline" }} />}
      {group}
    </Fragment>
  ));
}

export function WalletOverview() {
  const { balances, assetsState, tradingBalanceState, walletBalanceState, onTheWay } = useFunds({ onTheWay: "all" });
  const { selectedAddresses: { tradeAddress } } = useProfile();
  const [hideZero, setHideZero] = useState(true);
  const rows = assetsState === "ready"
    ? balances.map(balance => toAssetRow(balance, tradeAddress ? tradingBalanceState : "failed", walletBalanceState))
    : [];
  const symbolCounts = new Map<string, number>();
  for (const row of rows) {
    const symbol = displaySymbol(row.ticker);
    symbolCounts.set(symbol, (symbolCounts.get(symbol) ?? 0) + 1);
  }
  const shown = hideZero ? rows.filter(row => !isZeroRow(row) || onTheWay?.toExchange?.has(row.id) || onTheWay?.toWallet?.has(row.id)) : rows;
  const action = "rounded-md border border-border px-3 py-2 text-sm font-semibold hover:bg-surface-2";
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <Link className={action} to={WALLET.deposit}>{T.addFunds}</Link>
        <Link className={action} to={WALLET.withdraw}>{T.sendToWallet}</Link>
        <Link className={action} to={TRADE.markets}>{T.trade}</Link>
      </div>
      <Card className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <h2 className="font-semibold">{T.coins}</h2>
          <label className="flex items-center gap-2 text-xs text-muted cursor-pointer">
            <input type="checkbox" checked={hideZero} onChange={e => setHideZero(e.target.checked)} />
            {T.hideZero}
          </label>
        </div>
        {rows.length > 0 && <p className="px-4 pt-3 text-xs text-muted">{T.walletScope}</p>}
        {!shown.length && <p role={assetsState === "failed" ? "alert" : "status"} className="p-6 text-center text-sm text-muted">
          {assetsState === "loading" ? T.checkingCoins : assetsState === "failed" ? T.failedCoins : rows.length ? T.allZero : T.empty}
        </p>}
        {!!shown.length && <ul aria-label={T.coins} className="divide-y divide-border">
          {shown.map(row => {
            const symbol = displaySymbol(row.ticker);
            const sharedSymbol = (symbolCounts.get(symbol) ?? 0) > 1;
            const coinName = sharedSymbol ? SEND_TO_WALLET.namedCoin(symbol, row.id) : symbol;
            const tradingMessage = tradeAddress ? readMessage(tradingBalanceState, row.cachedTrading) : T.noDevice;
            const walletMessage = readMessage(walletBalanceState, row.cachedWallet);
            const coming = onTheWay?.toExchange?.get(row.id), leaving = onTheWay?.toWallet?.get(row.id);
            return <li key={row.id} className="min-w-0 px-4 py-4 max-sm:px-[12px]">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <div>
                  <h3 className="break-all font-semibold">{symbol}</h3>
                  <span className="break-words text-xs text-muted">{row.name}</span>
                  {sharedSymbol && <span className="block break-all font-mono text-xs text-muted">{row.id}</span>}
                </div>
                <div className="min-w-0">
                  <span className="block text-xs text-muted">{T.total}</span>
                  <strong className="font-mono">{row.total === null ? UNKNOWN_FIGURE : groupedBalance(`${row.total} ${symbol}`)}</strong>
                </div>
              </div>
              <dl className="my-3 grid gap-2 text-sm sm:grid-cols-2">
                <div><dt className="text-xs text-muted">{T.ready}</dt><dd className="font-mono">{groupedBalance(row.ready ?? UNKNOWN_FIGURE)}</dd></div>
                <div><dt className="text-xs text-muted">{T.inWaitingTrades}</dt><dd className="font-mono">{groupedBalance(row.held ?? UNKNOWN_FIGURE)}</dd></div>
              </dl>
              {row.total === null && <p className="mb-2 text-xs text-muted">{T.partial}</p>}
              {tradingMessage && <p className="mb-2 text-xs text-muted">{tradingMessage}</p>}
              {coming !== undefined && <p className="mb-2 text-sm">{coming === null ? T.toExchangeUnknown : groupedBalance(T.toExchange(coming, symbol))}</p>}
              {leaving !== undefined && <p className="mb-2 text-sm">{leaving === null ? T.toWalletUnknown : groupedBalance(T.toWallet(leaving, symbol))}</p>}
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-border/60 pt-2 text-sm">
                <dl className="flex min-w-0 flex-wrap gap-x-4 gap-y-1">
                  <div className="min-w-0">
                    <dt className="text-muted">{T.inWallet}</dt>
                    <dd className="font-mono">{groupedBalance(walletMessage ?? row.wallet ?? UNKNOWN_FIGURE)}</dd>
                  </div>
                  {row.id === "native" && walletBalanceState === "ready" && <div className="min-w-0">
                    <dt className="text-muted">{T.unlocked}</dt>
                    <dd className="font-mono">{groupedBalance(row.unlocked ?? UNKNOWN_FIGURE)}</dd>
                  </div>}
                </dl>
                <Link to={transferLink("to-trading", row.id)} aria-label={T.addCoin(coinName)} className="inline-flex min-h-11 min-w-[44px] items-center text-text underline trade-focus scroll-mt-[5px] scroll-mb-[calc(40dvh+5px)] md:scroll-mb-[5px] md:scroll-mt-[min(40dvh,calc(6rem+5px))]">{T.add}</Link>
              </div>
              {row.id === "native" && walletBalanceState === "ready" && row.wallet === null &&
                <p className="text-xs text-muted">{T.walletTotalUnknown}</p>}
            </li>;
          })}
        </ul>}
      </Card>
      <Link to={WALLET.accounts} className="self-start text-xs font-semibold text-text underline trade-focus">{T.device}</Link>
    </div>
  );
}
