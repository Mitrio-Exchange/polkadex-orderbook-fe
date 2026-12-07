import { EXIT_PATH } from "@/lib/routes/appPaths";
import { EXIT_RECOVERY } from "@/copy/exitRecovery";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useFunds } from "@orderbook/core/hooks";
import {
  RiArrowDownLine,
  RiArrowUpLine,
  RiArrowRightLine,
} from "@remixicon/react";

import { Page, PageTitle, ConnectGate } from "./_shared";
import { Card, Button } from "@/ui";
import { num } from "@/lib/format";
import { ListState } from "@/components/common/ListState";
import { TRADE, WALLET, transferLink } from "@/lib/routes/wallet";
import {
  columnTotal,
  toAssetRow,
  visibleRows,
  type AssetRow,
} from "@/lib/wallet/overview";
import { UNKNOWN_FIGURE } from "@/lib/trading/tickerDisplay";
import { displaySymbol } from "@/lib/chain/displaySymbol";
import { FUNDS as T } from "@/copy/funds";
import { HISTORY_TAB, historyLink } from "@/lib/routes/history";

/**
 * The Funds page: coins in your wallet and coins ready to trade, side by side.
 *
 * WORDS (story A2, sprint 2)
 * The panels were "Funding" and "Trading" under a subtitle about a funding
 * account and a trading account (review 2026-11-18, 2.2 stuck point 7), which
 * PRODUCT.md P1 forbids. They now use docs/UX.md's names from TERMS. The two
 * panels themselves stay until the one-balance page (story A7, sprint 9); the
 * history below about why there are two is kept as the record of that choice.
 *
 * WHY TWO PANELS AND NOT TWO TABS
 * The hardest thing about this product is that a user must hold both accounts in
 * their head at once and understand that trading needs the second one. A tab
 * shows one and hides the other, which is exactly backwards. The arrow between
 * the panels is doing real work: it names the direction of travel and makes
 * Transfer visibly the thing that connects them.
 *
 * NAMING
 * "Funding", never "Main". Main describes the architecture; Funding describes
 * what the account is for, and it is what Binance and Bybit call the same thing.
 * Decided by Ajeesh 2026-08-14. Superseded for the words the user sees by
 * PRODUCT.md P1 and docs/UX.md 6.1; code identifiers still say funding.
 */
export function Wallet() {
  return (
    <Page className="max-w-5xl">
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
          <Link to={historyLink(HISTORY_TAB.withdrawals)} className="text-sm text-accent-2 font-semibold">
            {T.history}
          </Link>
        }
      />
      <Link to={EXIT_PATH} className="self-start text-sm text-accent-2 underline">{EXIT_RECOVERY.title}</Link>
      <ConnectGate label={T.connect}>
        <WalletOverview />
      </ConnectGate>
    </Page>
  );
}

export function WalletOverview() {
  const { balances, loading, isError } = useFunds() as {
    balances?: unknown[];
    loading?: boolean;
    isError?: boolean;
  };
  const [hideZero, setHideZero] = useState(true);

  const rows: AssetRow[] = useMemo(
    () =>
      ((balances ?? []) as { asset?: unknown }[])
        .filter((b) => b?.asset)
        .map((b) => toAssetRow(b as never)),
    [balances]
  );

  const shown = useMemo(() => visibleRows(rows, hideZero), [rows, hideZero]);
  const fundingTotal = columnTotal(rows, "funding");
  const tradingTotal = columnTotal(rows, "trading");

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr] items-stretch">
        <AccountPanel
          title={T.inWallet}
          caption={T.inWalletDetail}
          total={fundingTotal}
          actions={
            <Link to={WALLET.deposit} className="flex-1">
              <Button full size="sm" variant="secondary">
                <RiArrowDownLine className="w-3.5 h-3.5" /> {T.addFunds}
              </Button>
            </Link>
          }
        />

        {/* Not decoration. It states the direction of travel, and it is the
            only place Transfer is introduced as the thing joining the two. */}
        <div className="hidden md:flex flex-col items-center justify-center gap-2 px-1">
          <RiArrowRightLine className="w-5 h-5 text-muted" />
          <Link to={transferLink("to-trading")}>
            <Button size="sm" variant="secondary">{T.move}</Button>
          </Link>
        </div>

        {/*
          Send to wallet sits on this panel because it moves coins OUT of it.
          It sat under the wallet panel, beside Add funds, as "Withdraw".
        */}
        <AccountPanel
          title={T.ready}
          caption={T.readyDetail}
          total={tradingTotal}
          actions={
            <>
              <Link to={TRADE.markets} className="flex-1">
                <Button full size="sm">{T.trade}</Button>
              </Link>
              <Link to={WALLET.withdraw} className="flex-1">
                <Button full size="sm" variant="ghost">
                  <RiArrowUpLine className="w-3.5 h-3.5" /> {T.sendToWallet}
                </Button>
              </Link>
            </>
          }
        />

        <div className="md:hidden">
          <Link to={transferLink("to-trading")}>
            <Button full size="sm" variant="secondary">
              {T.move}
            </Button>
          </Link>
        </div>
      </div>

      {/*
        Reachable, not just routed. A backup screen nobody can find is the same
        as no backup screen - and the key-elsewhere message tells users to
        produce a file from here.
      */}
      <Link to={WALLET.accounts} className="text-xs text-accent-2 font-semibold self-start">
        {T.device}
      </Link>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <span className="text-sm font-semibold">{T.coins}</span>
          <label className="flex items-center gap-2 text-xs text-muted cursor-pointer">
            <input
              type="checkbox"
              checked={hideZero}
              onChange={(e) => setHideZero(e.target.checked)}
            />
            {T.hideZero}
          </label>
        </div>

        <div className="grid grid-cols-[2fr_1fr_1fr_1fr] gap-2 px-4 py-2.5 text-xs font-semibold text-muted border-b border-border">
          <span>{T.coin}</span>
          <span className="text-right">{T.inWallet}</span>
          <span className="text-right">{T.ready}</span>
          <span className="text-right">{T.inWaitingTrades}</span>
        </div>

        {/*
          Failure before emptiness, as everywhere. "No assets" is a claim about
          the user's holdings and may only be made when the read succeeded.
          Counted on `rows`, not `shown`: hiding zero balances is a filter the
          user applied, not a fact about their account.
        */}
        <ListState
          isLoading={!!loading}
          isError={!!isError}
          count={rows.length}
          emptyText={T.empty}
          className="text-center py-12 text-sm"
        />

        {rows.length > 0 && shown.length === 0 && (
          <div className="text-center py-12 text-sm text-muted">
            {T.allZero}
          </div>
        )}

        {shown.map((r, i) => (
          <div
            key={r.id || r.ticker}
            className={`grid grid-cols-[2fr_1fr_1fr_1fr] gap-2 px-4 py-3 items-center text-sm border-b border-border/60 ${
              i % 2 ? "bg-surface-2/40" : ""
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 shrink-0 rounded-full bg-surface-2 grid place-items-center text-xs">
                {displaySymbol(r.ticker).slice(0, 2)}
              </span>
              <div className="flex flex-col min-w-0">
                <span className="font-semibold truncate">{displaySymbol(r.ticker)}</span>
                {r.name && (
                  <span className="text-xs text-muted truncate">{r.name}</span>
                )}
              </div>
            </div>
            <Figure value={r.funding} />
            <Figure value={r.trading} strong />
            <Figure value={r.inOrders} muted />
          </div>
        ))}
      </Card>
    </div>
  );
}

/** A balance, or a hyphen. Never a zero we did not measure. */
function Figure({
  value,
  strong,
  muted,
}: {
  value: number | null;
  strong?: boolean;
  muted?: boolean;
}) {
  return (
    <span
      className={`text-right mono ${strong ? "font-semibold" : ""} ${
        muted ? "text-muted" : ""
      }`}
    >
      {value === null ? UNKNOWN_FIGURE : num(value, 6)}
    </span>
  );
}

function AccountPanel({
  title,
  caption,
  total,
  actions,
}: {
  title: string;
  caption: string;
  total: { value: number | null; complete: boolean; ticker?: string; mixed?: boolean };
  actions: React.ReactNode;
}) {
  return (
    <Card className="p-4 flex flex-col gap-3">
      <div>
        <div className="text-sm font-semibold">{title}</div>
        <div className="text-xs text-muted">{caption}</div>
      </div>
      {/*
        Coins without prices have no sum. That is a known state, so it is said in
        words in place of the total, never drawn as the unknown mark (review of #42).
      */}
      {total.mixed ? (
        <div className="text-sm text-muted">{T.mixed}</div>
      ) : (
        <div className="text-2xl font-bold mono">
          {total.value === null ? UNKNOWN_FIGURE : `${num(total.value, 4)}${total.ticker ? ` ${displaySymbol(total.ticker)}` : ""}`}
        </div>
      )}
      {/*
        A partial total is stated as partial. Silently under-reporting is how a
        balance screen tells someone they have less than they do.
      */}
      {total.value !== null && !total.complete && (
        <div className="text-xs text-muted">
          {T.partial}
        </div>
      )}
      <div className="flex gap-2 mt-auto">{actions}</div>
    </Card>
  );
}
