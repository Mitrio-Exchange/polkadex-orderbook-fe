import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useFunds, useMarkets, useOpenOrders, useTransactions, useWithdraw } from "@orderbook/core/hooks";
import { useProfile } from "@orderbook/core/providers/user/profile";
import { useDepositRecovery } from "@orderbook/core/hooks/useDepositRecovery";
import { useOrderRecovery } from "@orderbook/core/hooks/useOrderRecovery";
import type { Transaction } from "@orderbook/core/utils/orderbookService/types";
import { BUY_COINS } from "@/copy/buyCoins";
import { FUNDS } from "@/copy/funds";
import { HOME as T } from "@/copy/home";
import { TERMS } from "@/copy/terms";
import { TRANSFER_STATUS } from "@/copy/transferStatus";
import { HISTORY_TAB, historyLink } from "@/lib/routes/history";
import { TRADE, WALLET, transferLink } from "@/lib/routes/wallet";
import { marketLabel } from "@/lib/trading/marketRef";
import { walletHoldingText } from "@/lib/wallet/overview";
import { transferStatusKind, type TransferDirection } from "@/lib/wallet/transferStatus";
import { Card } from "@/ui";
import { Page, PageTitle } from "./_shared";

const linkStyle = "text-sm font-semibold text-text underline underline-offset-2 trade-focus";
const amountStyle = "font-mono tabular-nums break-all";

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section aria-label={title} className="min-w-0">
    <Card className="h-full p-4 sm:p-5 space-y-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </Card>
  </section>;
}

export function Home() {
  const { list, loading, isError, tickerLoading } = useMarkets();
  const { selectedAddresses } = useProfile();
  const [choice, setChoice] = useState("");
  const selected = list.find(m => m.id === choice);
  const marketState = isError ? <p role="alert">{T.marketFailure}</p>
    : loading ? <p role="status">{T.loadingMarkets}</p>
    : list.length === 0 ? <p role="status">{T.noMarkets}</p> : null;
  return <Page className="max-w-5xl">
    <PageTitle title={TERMS.home} />
    <div className="grid gap-4 md:grid-cols-2">
      <Panel title={T.prices}>
        {marketState ?? <ul className="divide-y divide-border">
          {list.map(m => <li key={m.id} className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2">
            <Link className={linkStyle} to={TRADE.trading(encodeURIComponent(m.id))}>{m.name}</Link>
            <span className={amountStyle}>{m.last ?? (tickerLoading ? T.priceLoading : T.unknown)}</span>
          </li>)}
        </ul>}
      </Panel>
      <Panel title={BUY_COINS.title}>
        {marketState ?? <>
          <label className="block space-y-1 text-sm font-medium">
            <span>{T.market}</span>
            <select className="block w-full min-h-11 rounded-lg border border-border bg-bg px-3" value={selected?.id ?? ""}
              onChange={event => setChoice(event.target.value)}>
              <option value="">{T.choose}</option>
              {list.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
          {selected && <Link className={linkStyle} to={TRADE.buy(selected.id)}>{BUY_COINS.buy(selected.baseAsset.ticker)}</Link>}
        </>}
      </Panel>
      {selectedAddresses?.mainAddress && <HomeAccount key={selectedAddresses.mainAddress} main={selectedAddresses.mainAddress}
        hasKey={!!selectedAddresses.tradeAddress} />}
    </div>
  </Page>;
}

function HomeAccount({ main, hasKey }: { main: string; hasKey: boolean }) {
  const funds = useFunds();
  const moves = useTransactions();
  const savedOrder = useOrderRecovery();
  const savedAdd = useDepositRecovery(main);
  const savedSends = useWithdraw(true);
  // Live rows lack the local nonce. Link to the journal once without counting
  // another transfer or guessing a match from the amount.
  const sendsUnread = savedSends.reading || savedSends.readFailed;
  const pendingSend = !sendsUnread && savedSends.attempts?.some(a => a.state === "pending");
  const walletReady = funds.walletBalanceState === "ready";
  const tradingReady = hasKey && funds.tradingBalanceState === "ready";
  const setup = <p>{T.keyNeeded} <Link className={linkStyle} to={WALLET.accounts}>{TERMS.thisDevice}</Link></p>;
  return <>
    <Panel title={T.holdings}>
      {!hasKey && setup}
      {funds.walletBalanceState === "stale" && <p role="status">{FUNDS.walletStale}</p>}
      {hasKey && funds.tradingBalanceState === "stale" && <p role="status">{FUNDS.exchangeStale}</p>}
      {funds.walletBalanceState === "failed" && <p role="alert">{T.walletFailed}</p>}
      {hasKey && funds.tradingBalanceState === "failed" && <p role="alert">{T.tradingFailed}</p>}
      {funds.assetsState === "failed" ? <p role="alert">{T.coinsFailed}</p>
        : funds.assetsState === "loading" ? <p role="status">{T.checkingFunds}</p> : <>
        {(funds.walletBalanceState === "loading" || (hasKey && funds.tradingBalanceState === "loading")) && <p role="status">{T.checkingFunds}</p>}
        {funds.balances.map(row => <div className="space-y-1 border-t border-border pt-2" key={row.asset.id}>
          <h3 className="font-semibold">{row.asset.ticker}</h3>
          <dl className="space-y-1 text-sm">
            {([
              [TERMS.inWallet, walletReady && walletHoldingText(row)],
              [TERMS.readyToTrade, tradingReady && row.freeText],
              [TERMS.inWaitingTrades, tradingReady && row.reservedText],
            ] as const).map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-x-3">
              <dt className="text-muted">{label}</dt><dd className={amountStyle}>{value || T.unknown}</dd>
            </div>)}
          </dl>
        </div>)}
        {walletReady && tradingReady && funds.balances.length === 0 && <p>{FUNDS.empty}</p>}
      </>}
      <Link className={linkStyle} to={WALLET.root}>{FUNDS.open}</Link>
    </Panel>
    <Panel title={T.activity}>
      {hasKey ? <WaitingOrders /> : setup}
      <PendingMoves rows={moves.deposits} direction="deposit" loading={moves.isDepositLoading} failed={moves.isDepositError} />
      {hasKey && <PendingMoves rows={moves.allWithdrawals} direction="withdrawal" loading={moves.isWithdrawLoading} failed={moves.isWithdrawError}
        hideEmpty={sendsUnread || pendingSend} />}
      {pendingSend && <Link className={linkStyle} to={WALLET.withdraw}>{T.savedSend}</Link>}
      {(savedOrder.failed || savedAdd.failed || savedSends.readFailed) && <p role="alert">{T.savedFailed}</p>}
      {(savedOrder.loading || savedAdd.loading || savedSends.reading) && <p role="status">{T.checkingSaved}</p>}
      {!savedOrder.failed && savedOrder.attempt?.state === "pending" &&
        <Link className={linkStyle} to={historyLink(HISTORY_TAB.orders, { check: true })}>{T.savedTrade}</Link>}
      {!savedAdd.failed && savedAdd.attempt?.outcome.state === "unknown" &&
        <Link className={linkStyle} to={transferLink("to-trading")}>{T.savedAdd}</Link>}
    </Panel>
  </>;
}

function WaitingOrders() {
  const { openOrders, isError, isLoading } = useOpenOrders(undefined, true);
  if (isError) return <p role="alert">{T.ordersFailed}</p>;
  if (isLoading) return <p role="status">{T.checkingOrders}</p>;
  if (!openOrders.length) return <p>{T.noOrders}</p>;
  return <ul className="space-y-2">{openOrders.map(order => <li key={order.orderId}>
    <Link className={linkStyle} to={historyLink(HISTORY_TAB.open)}>
      {order.side === "Bid" ? T.buyOrder : T.sellOrder} · {marketLabel(order.market)} · {order.quantity}
    </Link>
  </li>)}</ul>;
}

function PendingMoves({ rows, direction, loading, failed, hideEmpty = false }: {
  rows: Transaction[]; direction: TransferDirection; loading: boolean; failed: boolean; hideEmpty?: boolean;
}) {
  const adding = direction === "deposit";
  if (failed) return <p role="alert">{adding ? T.addsFailed : T.sendsFailed}</p>;
  if (loading) return <p role="status">{adding ? T.checkingAdds : T.checkingSends}</p>;
  const pending = rows.map(row => ({ row, kind: transferStatusKind(row.status, direction) }))
    .filter(({ kind }) => kind !== "added" && kind !== "failed");
  if (!pending.length) return hideEmpty ? null : <p>{adding ? T.noAdds : T.noSends}</p>;
  return <ul className="space-y-2">
    {pending.map(({ row, kind }, index) => <li key={`${row.snapshot_id ?? ""}/${row.stid}/${index}`}>
      <Link className={linkStyle} to={historyLink(adding ? HISTORY_TAB.deposits : HISTORY_TAB.withdrawals)}>
        {row.amountText ?? T.unknown} {row.asset.ticker}
      </Link>
      <p className="text-sm text-muted">{TRANSFER_STATUS[kind]}</p>
    </li>)}
  </ul>;
}
