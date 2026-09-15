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
import { WALLET, transferLink } from "@/lib/routes/wallet";
import {
  columnTotal,
  toAssetRow,
  visibleRows,
  type AssetRow,
} from "@/lib/wallet/overview";
import { UNKNOWN_FIGURE } from "@/lib/trading/tickerDisplay";
import { displaySymbol } from "@/lib/chain/displaySymbol";

/**
 * The wallet overview: Funding and Trading, side by side, on one screen.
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
 * Decided by Ajeesh 2026-08-14.
 */
export function Wallet() {
  return (
    <Page className="max-w-5xl">
      <PageTitle
        title="Wallet"
        subtitle="Your funding account holds deposits. Your trading account holds what you can trade."
      />
      <ConnectGate label="Connect to see your balances">
        <WalletOverview />
      </ConnectGate>
    </Page>
  );
}

function WalletOverview() {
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
          title="Funding"
          caption="On chain, from deposits"
          total={fundingTotal}
          actions={
            <>
              <Link to={WALLET.deposit} className="flex-1">
                <Button full size="sm" variant="secondary">
                  <RiArrowDownLine className="w-3.5 h-3.5" /> Deposit
                </Button>
              </Link>
              <Link to={WALLET.withdraw} className="flex-1">
                <Button full size="sm" variant="ghost">
                  <RiArrowUpLine className="w-3.5 h-3.5" /> Withdraw
                </Button>
              </Link>
            </>
          }
        />

        {/* Not decoration. It states the direction of travel, and it is the
            only place Transfer is introduced as the thing joining the two. */}
        <div className="hidden md:flex flex-col items-center justify-center gap-2 px-1">
          <RiArrowRightLine className="w-5 h-5 text-muted" />
          <Link to={transferLink("to-trading")}>
            <Button size="sm" variant="secondary">Transfer</Button>
          </Link>
        </div>

        <AccountPanel
          title="Trading"
          caption="Available to trade"
          total={tradingTotal}
          actions={
            <Link to="/markets" className="flex-1">
              <Button full size="sm">Trade</Button>
            </Link>
          }
        />

        <div className="md:hidden">
          <Link to={transferLink("to-trading")}>
            <Button full size="sm" variant="secondary">
              Transfer between them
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
        Trading accounts and backups
      </Link>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <span className="text-sm font-semibold">Assets</span>
          <label className="flex items-center gap-2 text-xs text-muted cursor-pointer">
            <input
              type="checkbox"
              checked={hideZero}
              onChange={(e) => setHideZero(e.target.checked)}
            />
            Hide zero balances
          </label>
        </div>

        <div className="grid grid-cols-[2fr_1fr_1fr_1fr] gap-2 px-4 py-2.5 text-xs font-semibold text-muted border-b border-border">
          <span>Asset</span>
          <span className="text-right">Funding</span>
          <span className="text-right">Trading</span>
          <span className="text-right">In orders</span>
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
          emptyText="No assets yet. Deposit to get started."
          className="text-center py-12 text-sm"
        />

        {rows.length > 0 && shown.length === 0 && (
          <div className="text-center py-12 text-sm text-muted">
            Every balance is zero. Untick "Hide zero balances" to see them.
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
  total: { value: number | null; complete: boolean };
  actions: React.ReactNode;
}) {
  return (
    <Card className="p-4 flex flex-col gap-3">
      <div>
        <div className="text-sm font-semibold">{title}</div>
        <div className="text-xs text-muted">{caption}</div>
      </div>
      <div className="text-2xl font-bold mono">
        {total.value === null ? UNKNOWN_FIGURE : num(total.value, 4)}
      </div>
      {/*
        A partial total is stated as partial. Silently under-reporting is how a
        balance screen tells someone they have less than they do.
      */}
      {total.value !== null && !total.complete && (
        <div className="text-xs text-muted">
          Some balances could not be read, so this total is incomplete.
        </div>
      )}
      <div className="flex gap-2 mt-auto">{actions}</div>
    </Card>
  );
}
