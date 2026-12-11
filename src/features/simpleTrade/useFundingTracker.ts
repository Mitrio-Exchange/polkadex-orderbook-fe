import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { SimpleDraft } from "@/lib/trade/draft";
import { normaliseTypedAmount } from "@/lib/amount/typedAmount";
import { balanceText } from "@/lib/wallet/exactCapacity";
import { depositHash } from "@/lib/wallet/depositHistory";

type Tracker = SimpleDraft & { version: 1; scope: string; hash: string };

function readTracker(value: unknown): Tracker | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<Tracker>;
  if (v.version !== 1 || typeof v.scope !== "string" || !depositHash(v.hash) ||
    (v.side !== "buy" && v.side !== "sell") || typeof v.typed !== "string" || v.typed.length > 100 ||
    (v.typed !== "" && balanceText(normaliseTypedAmount(v.typed)) === null)) return null;
  return { version: 1, scope: v.scope, hash: v.hash, side: v.side, typed: v.typed };
}

/** Only this navigation entry can reopen the sheet. The deposit journal owns its status. */
export function useFundingTracker(scope: string | null, draft: SimpleDraft, setDraft: (draft: SimpleDraft) => void) {
  const location = useLocation();
  const navigate = useNavigate();
  const entry = location.state?.fundingTracker;
  const pending = useRef(readTracker(entry));
  const [restored, setRestored] = useState<Tracker | null>(null);
  const update = useCallback((tracker: Tracker | null) => {
    const state = { ...location.state };
    if (tracker) state.fundingTracker = tracker;
    else delete state.fundingTracker;
    // The signed transfer is already journaled. Browser history is optional.
    try { navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, { state, replace: true }); }
    catch { /* The wallet's saved transfer remains available on the transfer page. */ }
  }, [location, navigate]);
  useLayoutEffect(() => {
    const initial = pending.current;
    if (!initial || !scope) return;
    pending.current = null;
    if (initial.scope !== scope || draft.typed || draft.side !== "buy" || entry?.hash !== initial.hash) {
      if (entry?.hash === initial.hash) update(null);
      return;
    }
    setDraft({ side: initial.side, typed: initial.typed });
    setRestored(initial);
  }, [scope, draft, entry, setDraft, update]);
  const active = restored && restored.scope === scope && restored.hash === entry?.hash ? restored : null;
  useLayoutEffect(() => {
    if (restored && !active) {
      setDraft({ side: "buy", typed: "" });
      setRestored(null);
      if (entry?.hash === restored.hash) update(null);
    }
  }, [restored, active, entry, update, setDraft]);
  return {
    restored: active,
    remember(hash: string) {
      if (scope && depositHash(hash)) update({ version: 1, scope, hash, ...draft });
    },
    clear() {
      pending.current = null;
      setRestored(null);
      if (entry) update(null);
    },
  };
}
