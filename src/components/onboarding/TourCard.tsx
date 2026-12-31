import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { useSettingsProvider } from "@orderbook/core/providers/public/settings";

import { TOUR } from "@/copy/tour";
import { bodyConnectCta } from "@/lib/onboarding/connectCta";
import { tourCopy, type TourFacts, tourProgress, tourVisibility } from "@/lib/onboarding/tour";
import { loadPreferences, savePreferences } from "@/lib/onboarding/tourStorage";
import { WALLET } from "@/lib/routes/wallet";
import { Card, Button } from "@/ui";
import { ConnectPrompt } from "./ConnectPrompt";

const guideFocus = "md:scroll-mt-[min(50dvh,calc(7rem+5px))]";
const guideAction = `${guideFocus} max-md:scroll-mt-[5px] max-md:scroll-mb-[calc(40dvh+5px)] md:scroll-mb-[5px] min-h-[44px] max-w-full text-left text-sm text-text underline underline-offset-4 [overflow-wrap:anywhere] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current`;

/** The guide and its replacement on Markets share the same preference, even if saving fails. */
export function TourCard({
  facts,
  withConnectPrompt = false,
  onDismissed,
}: {
  facts: TourFacts;
  withConnectPrompt?: boolean;
  onDismissed?: () => void;
}) {
  const { onToogleConnectExtension } = useSettingsProvider();
  const [prefs, setPrefs] = useState(() => loadPreferences());
  const [saveFailed, setSaveFailed] = useState(false);
  const connect = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef(false);

  useEffect(() => {
    setPrefs(loadPreferences());
  }, []);

  // Transfer focus only when the visitor replaces the guide or prompt.
  useLayoutEffect(() => {
    if (moveFocus.current && connect.current) {
      connect.current.focus();
      // A visible target can still be under the sticky phone navigation after a swap.
      connect.current.scrollIntoView?.({ block: "nearest" });
    }
    moveFocus.current = false;
  }, [prefs.dismissed]);

  function setDismissed(dismissed: boolean) {
    const next = { ...prefs, dismissed };
    moveFocus.current = true;
    setPrefs(next);
    setSaveFailed(!savePreferences(next));
    if (dismissed) onDismissed?.();
  }

  const visibility = tourVisibility(facts, prefs);
  const cta = bodyConnectCta({ isConnected: facts.isConnected, tourVisible: visibility.visible });
  if (withConnectPrompt && cta === "none") return null;
  if (!withConnectPrompt && !visibility.visible) return null;

  const step = visibility.visible ? visibility.step : "connect";
  const copy = tourCopy(step, null);
  // When the paragraph has too many lines to balance, keep the last two words together if they fit.
  const lastSpace = copy.body.lastIndexOf(" ");
  const pairStart = copy.body.lastIndexOf(" ", lastSpace - 1) + 1;
  const route = step === "fund" ? WALLET.deposit : step === "trade" ? "/markets" : null;
  const actions = (
    <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
      {route ? (
        <Link to={route}>
          <Button>{copy.action}</Button>
        </Link>
      ) : (
        <button type="button" ref={connect} className={`${guideAction} font-semibold`}
          onClick={() => onToogleConnectExtension(true)}>
          {copy.action}
        </button>
      )}
      <button type="button" className={guideAction} onClick={() => setDismissed(visibility.visible)}>
        {visibility.visible ? copy.secondary : TOUR.show}
      </button>
      {saveFailed && (
        <p role="status" className="w-full text-sm text-muted">
          {prefs.dismissed ? TOUR.cannotSave : TOUR.cannotSaveReopen}
        </p>
      )}
    </div>
  );

  if (cta === "prompt") return <ConnectPrompt>{actions}</ConnectPrompt>;

  const { completed, total } = tourProgress(facts);
  return (
    <Card className="mb-4 p-[16px] md:p-5">
      <div className="flex items-center justify-between gap-[8px]">
        <div className="flex min-w-0 flex-wrap items-center gap-[8px] text-xs text-muted">
          <span className="[text-wrap:balance]">{TOUR.step(completed + 1, total)}</span>
          <span className="flex min-w-0 gap-[4px]" aria-hidden>
            {Array.from({ length: total }).map((_, i) => (
              <span key={i} className={`h-[4px] w-[24px] rounded-full ${i < completed ? "bg-structure" : "bg-border"}`} />
            ))}
          </span>
        </div>
        {/* Allow the count to extend one line below Close, above the phone navigation. */}
        <button type="button" onClick={() => setDismissed(true)} aria-label={TOUR.close}
          className={`${guideFocus} max-md:scroll-mb-[calc(40dvh+1rem+5px)] h-[44px] w-[44px] shrink-0 text-muted hover:text-text text-[min(1.125rem,36px)] leading-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current`}>
          ×
        </button>
      </div>
      <h3 className="font-semibold text-text">{copy.title}</h3>
      <p className="mt-1 mb-2 text-sm text-muted max-w-prose [text-wrap:balance]">
        {copy.body.slice(0, pairStart)}
        <span className="inline-block w-max max-w-full align-top">{copy.body.slice(pairStart)}</span>
      </p>
      {actions}
    </Card>
  );
}
