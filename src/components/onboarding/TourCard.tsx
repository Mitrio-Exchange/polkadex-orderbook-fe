import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { useSettingsProvider } from "@orderbook/core/providers/public/settings";
import { useNativeApi } from "@orderbook/core/providers/public/nativeApi";
import { batches } from "@orderbook/core/utils/orderbookService/venue/chain";

import { Card, Button } from "@/ui";
import { tourCopy, type TourFacts, tourProgress, tourVisibility } from "@/lib/onboarding/tour";
import { loadPreferences, savePreferences } from "@/lib/onboarding/tourStorage";
import { WALLET } from "@/lib/routes/wallet";

/**
 * The first-run walk-through.
 *
 * The decision - which step, whether to show at all - lives in
 * `@/lib/onboarding/tour` and is tested there. This component renders it and
 * owns nothing else, because the moment a screen re-derives the rule inline,
 * one copy of it gets the order wrong and greets a trading user with "connect
 * your wallet".
 *
 * THREE THINGS IT DELIBERATELY IS NOT
 *
 * 1. NOT A MODAL. Nothing blocks the app. A person who wants to look around
 *    before committing money is a legitimate first-time user, not an
 *    incomplete funnel.
 * 2. NOT PERMANENT. Both design prototypes rendered a help strip gated on
 *    nothing, with no way to close it - it would greet someone on their
 *    four-hundredth visit. Dismissal here is real and persisted.
 * 3. NOT CLICK-DRIVEN. Steps complete when the chain says so. There is no
 *    "next" button, because a tour that advances on clicks teaches a sequence
 *    rather than reflecting a state, and then disagrees with the app.
 */
export function TourCard({
  facts,
  onDismissed,
}: {
  facts: TourFacts;
  /**
   * Told to the page, not just to storage. The page decides which connect CTA
   * to show, and without this it would keep believing the tour is visible for
   * the rest of the session - leaving no way in at all until a reload.
   */
  onDismissed?: () => void;
}) {
  const { onToogleConnectExtension } = useSettingsProvider();
  // Whether this runtime batches calls decides how many signatures the connect step names.
  const { api } = useNativeApi();
  const [prefs, setPrefs] = useState(() => loadPreferences());
  const [saveFailed, setSaveFailed] = useState(false);

  // Storage can be read before hydration in some browsers; re-read once on
  // mount so a dismissal made in another tab is respected here too.
  useEffect(() => {
    setPrefs(loadPreferences());
  }, []);

  const dismiss = useCallback(() => {
    const next = { ...prefs, dismissed: true };
    setPrefs(next);
    // Hide it either way - the click must do something visible - but remember
    // whether the choice will actually survive a reload, and say so rather than
    // letting the card silently reappear tomorrow with no explanation.
    setSaveFailed(!savePreferences(next));
    onDismissed?.();
  }, [prefs, onDismissed]);

  const visibility = tourVisibility(facts, prefs);
  if (!visibility.visible) return null;

  const copy = tourCopy(visibility.step, batches(api));
  const { completed, total } = tourProgress(facts);

  // Connect is a MODAL, not a route - it is triggered the same way the header
  // and ConnectGate trigger it. Sending it to /balances instead would be a dead
  // link dressed as a next step, and "nav points only at real routes" is one of
  // the principles the design bundle got right.
  const route =
    visibility.step === "fund" ? WALLET.deposit : visibility.step === "trade" ? "/markets" : null;

  return (
    <Card className="relative p-4 md:p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[11px] text-muted">
            {/*
              Counts steps DONE, not the current step's position. Someone on
              step 3 with two behind them has completed two - showing "3 of 3"
              to a person who has not traded overstates their progress.
            */}
            <span>
              Step {completed + 1} of {total}
            </span>
            <span className="flex gap-1" aria-hidden>
              {Array.from({ length: total }).map((_, i) => (
                <span
                  key={i}
                  className={`h-1 w-6 rounded-full ${
                    i < completed ? "bg-accent" : "bg-border"
                  }`}
                />
              ))}
            </span>
          </div>

          <h3 className="mt-2 font-semibold text-text">{copy.title}</h3>
          <p className="mt-1 text-sm text-muted max-w-prose">{copy.body}</p>

          {saveFailed && (
            <p className="mt-2 text-xs text-muted">
              This browser is blocking storage, so this may reappear next visit.
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {route ? (
              <Link to={route}>
                <Button>{copy.action}</Button>
              </Link>
            ) : (
              <Button onClick={() => onToogleConnectExtension(true)}>
                {copy.action}
              </Button>
            )}
            {/*
              "Look around first", never "Later". Both prototypes offered the
              same escape; one framed it as a choice and the other as a
              failure. Someone who has just connected a wallet to an exchange
              they have never used is not obliged to fund it immediately.
            */}
            <button
              type="button"
              onClick={dismiss}
              className="text-sm text-muted hover:text-text underline underline-offset-4"
            >
              {copy.secondary}
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss the getting started guide"
          className="shrink-0 text-muted hover:text-text text-lg leading-none px-1"
        >
          ×
        </button>
      </div>
    </Card>
  );
}
