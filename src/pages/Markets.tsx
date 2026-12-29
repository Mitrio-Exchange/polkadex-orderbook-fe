import { marketLabel } from "@/lib/trading/marketRef";
import { HOME } from "@/copy/home";
import { MARKET_SWITCH } from "@/copy/marketSwitch";
import { TERMS } from "@/copy/terms";
import { TERMINAL } from "@/copy/terminal";
import { marketSearchTerms } from "@/lib/trading/marketOptions";
import { SHELL } from "@/copy/shell";
import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { DEMO } from "@/copy/demo";
import { DEMO_PATH } from "@/lib/routes/appPaths";
import { Link, useNavigate } from "react-router-dom";
import { useMarkets } from "@orderbook/core/hooks";
import { RiSearchLine, RiStarFill, RiStarLine } from "@remixicon/react";

import { Page, PageTitle } from "./_shared";
import { Card, Field, Input } from "@/ui";
import { ListState } from "@/components/common/ListState";
import { dayFiguresState, tickerChange, tickerNumber } from "@/lib/trading/tickerDisplay";
import { DAY_FIGURES } from "@/copy/dayFigures";
import {BRAND, CHAIN} from "@/config/brand";
import { TourCard } from "@/components/onboarding/TourCard";
import { ConnectPrompt } from "@/components/onboarding/ConnectPrompt";
import { useTourFacts } from "@/lib/onboarding/useTourFacts";
import { bodyConnectCta } from "@/lib/onboarding/connectCta";
import { tourVisibility } from "@/lib/onboarding/tour";
import { loadPreferences } from "@/lib/onboarding/tourStorage";
import { useProfile } from "@orderbook/core/providers/user/profile";
import { favouriteLabel } from "@/lib/markets/favourites";

export function Markets() {
  const navigate = useNavigate();
  const { list, loading, isError, retryMarkets, tickersRead } = useMarkets();
  // The toggle and its localStorage persistence already existed in core;
  // nothing had ever called them. Despite the "Push" name it toggles.
  const { onUserFavoriteMarketPush } = useProfile();
  const [q, setQ] = useState("");
  const searchId = useId();
  const retry = useRef<HTMLButtonElement>(null);
  const [requested, setRequested] = useState(false);
  // Keep the same button through a pending read and a repeated failure. On
  // success, move focus before removing it only if the visitor stayed there.
  useLayoutEffect(() => {
    if (!requested || loading || isError) return;
    if (document.activeElement === retry.current) document.getElementById(searchId)?.focus();
    setRequested(false);
  }, [requested, loading, isError, searchId]);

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
  const needle = q.trim().toLowerCase();
  const rows = useMemo(() => {
    if (!needle) return all;
    return all.filter(m => [marketLabel(m), ...marketSearchTerms(m)]
      .some(term => term.toLowerCase().includes(needle)));
  }, [all, needle]);

  /*
    "Your search matched nothing" and "the exchange has no markets" are
    different sentences and only one of them is ever true. The old screen said
    "No markets found." for both - and, because there was no failure branch at
    all, it said it for a dead backend too.
  */
  // Decided on every market, not the filtered rows: whether the venue sends
  // 24-hour figures is a fact about the venue (#52).
  const day = dayFiguresState({ markets: all, tickersRead: tickersRead ?? 0 });
  const dayKnown = day === "shown";
  const columns = dayKnown ? "grid-cols-[2fr_1fr_1fr_1fr]" : "grid-cols-[2fr_1fr]";

  const headings = [TERMINAL.pair, DAY_FIGURES.last, ...(dayKnown ? [DAY_FIGURES.change, DAY_FIGURES.volume] : [])];
  const emptyText = all.length ? MARKET_SWITCH.noMatch : HOME.noMarkets;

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
        title={TERMS.markets}
        subtitle={SHELL.marketsIntro(BRAND.name, CHAIN.name)}
        right={
          <div className="w-72 min-w-0 max-w-full">
            <Field label={MARKET_SWITCH.search}>
              <span className="relative block">
                <RiSearchLine aria-hidden="true" className="pointer-events-none w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  id={searchId}
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  className="pl-9 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current focus-visible:shadow-[0_0_0_4px_var(--focus)]"
                />
              </span>
            </Field>
          </div>
        }
      />
      <Link to={DEMO_PATH} className="mb-4 inline-flex items-center min-h-[44px] text-sm font-semibold text-accent-2 underline">{DEMO.enter}</Link>
      <Card className="markets-list overflow-hidden [overflow-wrap:anywhere]">
        {day === "none" && all.length > 0 && (
          <p className="px-4 py-2 text-xs text-muted border-b border-border/60">{DAY_FIGURES.notYet}</p>
        )}
        {/*
          The rule lives in @/lib/lists/listState and is tested there: FAILURE IS
          CHECKED BEFORE EMPTINESS. This screen used to inline its own version,
          which had no failure case, so a dead backend rendered as a confident
          "No markets found." on the app's front door.

          Count visible rows, but use the full list to explain an empty result.
        */}
        <div role={loading || isError ? undefined : "status"}>
          <ListState
            isLoading={loading}
            isError={isError}
            count={rows.length}
            emptyText={emptyText}
            className={`flex justify-center text-center text-sm ${isError || requested ? "px-4 pt-6 pb-2" : "py-12"}`}
          />
        </div>
        {(isError || requested) && (
          <div className="px-4 pb-6 text-center">
            <button
              type="button"
              ref={retry}
              aria-disabled={loading || !isError}
              // Reserve the phone navigation's maximum height plus space for the focus outline.
              className="min-h-[44px] min-w-[44px] max-w-full max-md:scroll-mb-[calc(40dvh+4px)] text-sm font-semibold underline underline-offset-4 aria-disabled:no-underline aria-disabled:text-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-current"
              onClick={() => {
                if (loading || !isError) return;
                setRequested(true);
                void retryMarkets();
              }}
            >
              {MARKET_SWITCH.retry}
            </button>
          </div>
        )}
        {rows.length > 0 && (
          <div role="table" aria-label={TERMS.markets}>
            <div role="row" className={`markets-head grid ${columns} gap-2 px-4 py-3 text-xs font-semibold text-muted border-b border-border`}>
              {headings.map(label => (
                <span key={label} role="columnheader" className="first:text-left text-right">{label}</span>
              ))}
            </div>
            {rows.map(m => {
              const label = marketLabel(m);
              const change = tickerChange(m.price_change_percent_num);
              return (
                /*
                  THE ROW WAS A <button>, AND A BUTTON CANNOT CONTAIN A BUTTON.
                  The star had to become interactive - it rendered filled or not and
                  did nothing, which is the "does nothing" defect of learnings 5.8a -
                  so the row is a div now and the two actions are two real buttons.

                  The trade, stated rather than hidden: clicking anywhere on the row
                  used to navigate; now the NAME navigates. Keeping whole-row click
                  would have meant a div with role="button" wrapping another button,
                  which is invalid in the same way and worse for a screen reader.
                */
                <div
                  key={m.id}
                  role="row"
                  className={`markets-row grid ${columns} gap-2 px-4 py-3.5 w-full items-center hover:bg-price-highlight transition border-b border-border/60 text-sm`}
                >
                  <span role="cell" className="flex items-center gap-2 font-semibold min-w-0">
                    <button
                      type="button"
                      onClick={() => onUserFavoriteMarketPush(m.id)}
                      aria-pressed={!!m.isFavourite}
                      // Names the ACTION, not the state. "Favourite" is a state; a
                      // button has to say what pressing it does.
                      aria-label={favouriteLabel(!!m.isFavourite, label)}
                      title={favouriteLabel(!!m.isFavourite, label)}
                      className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] shrink-0 text-muted hover:text-accent-2 transition"
                    >
                      {m.isFavourite ? (
                        <RiStarFill className="w-3.5 h-3.5 text-accent-2" />
                      ) : (
                        <RiStarLine className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/trading/${m.id}`)}
                      className="min-h-[44px] min-w-[44px] text-left hover:text-accent-2 transition"
                    >
                      {label}
                    </button>
                  </span>
                  <span role="cell" data-label={DAY_FIGURES.last} className="text-right font-semibold mono [overflow-wrap:anywhere]">{tickerNumber(m.last)}</span>
                  {/*
                    `m.price_change_percent_num >= 0` was the old test, and
                    `undefined >= 0` is false - so a pair with no ticker yet was
                    painted red, asserting a fall nobody had measured.
                  */}
                  {dayKnown && <span role="cell" data-label={DAY_FIGURES.change}
                    className={`text-right font-semibold ${
                      change.tone === "up"
                        ? "text-up"
                        : change.tone === "down"
                          ? "text-down"
                          : "text-muted"
                    }`}
                  >
                    {change.text}
                  </span>}
                  {dayKnown && <span role="cell" data-label={DAY_FIGURES.volume} className="text-right text-muted mono [overflow-wrap:anywhere]">{tickerNumber(m.volume, 0)}</span>}
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </Page>
  );
}
