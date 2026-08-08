import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMarkets } from "@orderbook/core/hooks";
import { RiSearchLine, RiStarFill } from "@remixicon/react";

import { Page, PageTitle } from "./_shared";
import { Card, Input, Spinner } from "@/ui";
import { num, pct } from "@/lib/format";
import { BRAND } from "@/config/brand";
import { TourCard } from "@/components/onboarding/TourCard";
import { ConnectPrompt } from "@/components/onboarding/ConnectPrompt";
import { useTourFacts } from "@/lib/onboarding/useTourFacts";

export function Markets() {
  const navigate = useNavigate();
  const { list, loading } = useMarkets();
  const [q, setQ] = useState("");
  const tourFacts = useTourFacts();

  const rows = useMemo(() => {
    const data = list || [];
    if (!q) return data;
    const t = q.toLowerCase();
    return data.filter((m: any) => m.name?.toLowerCase().includes(t));
  }, [list, q]);

  return (
    <Page>
      {/*
        Markets is the app's front door (AD-15). It is one of only two routes
        that work without a wallet, so an arriving visitor sees real prices
        rather than a pitch - which is what someone coming from a CEX expects.
        The walk-through sits above it and disappears once they have traded.
      */}
      <TourCard facts={tourFacts} />

      {/*
        Separate from the tour on purpose. The tour explains and can be
        dismissed; this is the way IN and cannot, because dismissing an
        explanation is not the same as saying you do not want an account. It
        renders nothing once a wallet is connected.
      */}
      <div className="mt-3">
        <ConnectPrompt />
      </div>

      <PageTitle
        title="Markets"
        subtitle={`Every pair on ${BRAND.name}. Self-custodial, on the Polkadex chain.`}
        right={
          <div className="relative">
            <RiSearchLine className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search pair…"
              className="pl-9 w-56"
            />
          </div>
        }
      />
      <Card className="overflow-hidden">
        <div className="grid grid-cols-[2fr_1fr_1fr_1fr] gap-2 px-4 py-3 text-xs font-semibold text-muted border-b border-border">
          <span>Pair</span>
          <span className="text-right">Last</span>
          <span className="text-right">24h</span>
          <span className="text-right">Volume</span>
        </div>
        {loading && (
          <div className="flex justify-center py-12">
            <Spinner />
          </div>
        )}
        {!loading &&
          rows.map((m: any) => (
            <button
              key={m.id}
              onClick={() => navigate(`/trading/${m.id}`)}
              className="grid grid-cols-[2fr_1fr_1fr_1fr] gap-2 px-4 py-3.5 w-full items-center hover:bg-surface-2 transition border-b border-border/60 text-sm"
            >
              <span className="flex items-center gap-2 font-semibold">
                {m.isFavourite && <RiStarFill className="w-3.5 h-3.5 text-accent-2" />}
                {m.name}
              </span>
              <span className="text-right font-semibold mono">{num(m.last)}</span>
              <span className={`text-right font-semibold ${m.price_change_percent_num >= 0 ? "text-up" : "text-down"}`}>
                {pct(m.price_change_percent_num)}
              </span>
              <span className="text-right text-muted mono">{num(m.volume, 0)}</span>
            </button>
          ))}
        {!loading && rows.length === 0 && (
          <div className="text-center text-muted py-12 text-sm">No markets found.</div>
        )}
      </Card>
    </Page>
  );
}
