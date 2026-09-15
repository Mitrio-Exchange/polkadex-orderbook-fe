import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMarkets } from "@orderbook/core/hooks";
import { RiSearchLine, RiStarFill } from "@remixicon/react";

import { Page, PageTitle } from "./_shared";
import { Card, Input } from "@/ui";
import { ListState } from "@/components/common/ListState";
import { tickerChange, tickerNumber } from "@/lib/trading/tickerDisplay";
import {BRAND, CHAIN} from "@/config/brand";
import { TourCard } from "@/components/onboarding/TourCard";
import { ConnectPrompt } from "@/components/onboarding/ConnectPrompt";
import { useTourFacts } from "@/lib/onboarding/useTourFacts";
import { bodyConnectCta } from "@/lib/onboarding/connectCta";
import { tourVisibility } from "@/lib/onboarding/tour";
import { loadPreferences } from "@/lib/onboarding/tourStorage";

export function Markets() {
  const navigate = useNavigate();
  const { list, loading, isError } = useMarkets();
  const [q, setQ] = useState("");
  // Bumped when the tour is dismissed, so the CTA decision is re-made and the
  // banner takes over in the same render rather than after a reload.
  const [ctaEpoch, setCtaEpoch] = useState(0);
  const tourFacts = useTourFacts();
  // One ask in the body, or none. The header button is separate - it is
  // navigation furniture and stays on every screen.
  const cta = useMemo(
    () =>
      bodyConnectCta({
        isConnected: tourFacts.isConnected,
        tourVisible: tourVisibility(tourFacts, loadPreferences()).visible,
      }),
    // ctaEpoch is the dependency that matters: loadPreferences() reads storage,
    // which React cannot observe on its own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tourFacts.isConnected, tourFacts.hasTradingAccount, tourFacts.hasBalance, tourFacts.hasTraded, ctaEpoch]
  );

  const all = list || [];
  const rows = useMemo(() => {
    if (!q) return all;
    const t = q.toLowerCase();
    return all.filter((m: any) => m.name?.toLowerCase().includes(t));
  }, [all, q]);

  /*
    "Your search matched nothing" and "the exchange has no markets" are
    different sentences and only one of them is ever true. The old screen said
    "No markets found." for both - and, because there was no failure branch at
    all, it said it for a dead backend too.
  */
  const searching = q.trim().length > 0;
  const emptyText = searching
    ? `No pair matches "${q}".`
    : "No markets are listed yet.";

  return (
    <Page>
      {/*
        Markets is the app's front door (AD-15). It is one of only two routes
        that work without a wallet, so an arriving visitor sees real prices
        rather than a pitch - which is what someone coming from a CEX expects.
        The walk-through sits above it and disappears once they have traded.
      */}
      {/*
        Exactly one of these, decided in @/lib/onboarding/connectCta. The screen
        previously showed both plus the header button - three asks for the same
        thing, which reads as nagging. The tour explains and can be dismissed;
        the banner is its understudy and appears only when the tour does not, so
        closing an explanation never removes the way in.
      */}
      {cta === "tour" && (
        <TourCard facts={tourFacts} onDismissed={() => setCtaEpoch((n) => n + 1)} />
      )}
      {cta === "prompt" && <ConnectPrompt />}

      <PageTitle
        title="Markets"
        subtitle={`Every pair on ${BRAND.name}. Self-custodial, on ${CHAIN.name}.`}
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
        {/*
          The rule lives in @/lib/lists/listState and is tested there: FAILURE IS
          CHECKED BEFORE EMPTINESS. This screen used to inline its own version,
          which had no failure case, so a dead backend rendered as a confident
          "No markets found." on the app's front door.

          Counted on `all`, not `rows`: whether the exchange has markets is a
          fact about the exchange, and filtering it to nothing locally is not
          the same event.
        */}
        <ListState
          isLoading={loading}
          isError={isError}
          count={searching ? rows.length : all.length}
          emptyText={emptyText}
          className="text-center py-12 text-sm"
        />
        {rows.map((m: any) => {
          const change = tickerChange(m.price_change_percent_num);
          return (
            <button
              key={m.id}
              onClick={() => navigate(`/trading/${m.id}`)}
              className="grid grid-cols-[2fr_1fr_1fr_1fr] gap-2 px-4 py-3.5 w-full items-center hover:bg-surface-2 transition border-b border-border/60 text-sm"
            >
              <span className="flex items-center gap-2 font-semibold">
                {m.isFavourite && <RiStarFill className="w-3.5 h-3.5 text-accent-2" />}
                {m.name}
              </span>
              <span className="text-right font-semibold mono">{tickerNumber(m.last)}</span>
              {/*
                `m.price_change_percent_num >= 0` was the old test, and
                `undefined >= 0` is false - so a pair with no ticker yet was
                painted red, asserting a fall nobody had measured.
              */}
              <span
                className={`text-right font-semibold ${
                  change.tone === "up"
                    ? "text-up"
                    : change.tone === "down"
                      ? "text-down"
                      : "text-muted"
                }`}
              >
                {change.text}
              </span>
              <span className="text-right text-muted mono">{tickerNumber(m.volume, 0)}</span>
            </button>
          );
        })}
      </Card>
    </Page>
  );
}
