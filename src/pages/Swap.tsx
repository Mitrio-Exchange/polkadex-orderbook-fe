import { useState } from "react";
import { Link } from "react-router-dom";
import { useMarkets } from "@orderbook/core/hooks";

import { Page, PageTitle } from "./_shared";
import { Button, Card, Input } from "@/ui";
import { BUY_COINS as T } from "@/copy/buyCoins";
import { TRADE, WALLET } from "@/lib/routes/wallet";

/** Keep /swap bookmarks working, but only offer the real orderbook buy path. */
export function Swap() {
  const { list, loading, isError } = useMarkets();
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  // This shared catalogue already excludes disabled and blocked markets.
  // Never guess a market from a ticker, or show choices from a failed read.
  const rows = list.filter(market =>
    `${market.baseAsset.ticker} ${market.quoteAsset.ticker} ${market.name}`.toLowerCase().includes(query));

  return (
    <Page className="max-w-lg">
      <PageTitle title={T.title} subtitle={T.subtitle} />
      <Card className="p-5 space-y-4">
        <div className="text-sm text-muted space-y-1">
          <p>{T.next}</p>
          <p>{T.confirm}</p>
        </div>
        <div>
          <label htmlFor="buy-coin-search" className="block text-sm font-semibold mb-2">{T.search}</label>
          <Input id="buy-coin-search" value={search} placeholder={T.placeholder}
            onChange={event => setSearch(event.target.value)} />
        </div>
        {isError ? <p role="alert" className="text-sm text-failure">{T.failed}</p>
          : loading ? <p role="status" className="text-sm text-muted">{T.loading}</p>
          : list.length === 0 ? <p role="status" className="text-sm text-muted">{T.empty}</p>
          : rows.length === 0 ? <div className="space-y-2">
              <p role="status" className="text-sm text-muted">{T.noMatch}</p>
              <Button variant="secondary" onClick={() => setSearch("")}>{T.clear}</Button>
            </div>
          : <ul className="space-y-2">
              {rows.map(market => <li key={market.id}>
                <Link to={TRADE.buy(market.id)}
                  className="flex flex-wrap items-center justify-between gap-2 min-h-12 p-3 rounded-lg border border-border hover:bg-surface-2 trade-focus">
                  <span className="font-semibold text-sm">{T.buy(market.baseAsset.ticker)}</span>
                  <span className="text-sm text-muted">{T.spend(market.quoteAsset.ticker)}</span>
                </Link>
              </li>)}
            </ul>}
      </Card>
      <div className="mt-4 text-sm text-muted space-y-2">
        <p>{T.funds}</p>
        <p>{T.network}</p>
        <div className="flex flex-wrap gap-4">
          <Link to={WALLET.deposit} className="inline-flex items-center min-h-[44px] text-text underline trade-focus">{T.add}</Link>
          <Link to={TRADE.markets} className="inline-flex items-center min-h-[44px] text-text underline trade-focus">{T.browse}</Link>
        </div>
      </div>
    </Page>
  );
}
