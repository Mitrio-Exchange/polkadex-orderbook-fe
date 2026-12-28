import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import { COLLECTION_FEE_AGE, type CollectionReview, type CollectionLeaf } from "@orderbook/core/utils/orderbookService/venue/collectionFee";
import { textUnits, unitsText } from "@orderbook/core/utils/orderbookService/venue/units";
import { depositInteger } from "@/lib/wallet/depositHistory";
import { useWithdrawsProvider } from "@orderbook/core/providers/user/withdrawsProvider";
import { useConnectWalletProvider } from "@orderbook/core/providers/user/connectWalletProvider";
import { useSettingsProvider } from "@orderbook/core/providers/public/settings";

import { Button, Card, Spinner } from "@/ui";
import { UNKNOWN_FIGURE } from "@/lib/trading/tickerDisplay";
import { venueNative } from "@/config/venue";
import { displaySymbol } from "@/lib/chain/displaySymbol";
import { claimState, claimHint, isHeld, isSettling, type ClaimGroup, type ClaimItem } from "@/lib/wallet/claims";
import { COLLECT as T } from "@/copy/collect";
import { aboutTime } from "@/copy/wait";

function targetLeaf(item: ClaimItem): CollectionLeaf | null {
  const places = item.asset?.decimal;
  const index = item.index;
  if (!item.asset?.id || typeof index !== "number" || !Number.isSafeInteger(index) || index < 0 || typeof places !== "number" ||
    !Number.isInteger(places) || places < 0 || places > 38 || !item.amountText) return null;
  const value = textUnits(item.amountText, places);
  return value !== null && value > 0n ? { index, asset: item.asset.id, units: value.toString() } : null;
}

// Remount when the wallet or the displayed leaves change. Late reads belong to their original group.
function CollectGroup({ group }: { group: ClaimGroup }) {
  const { onQuoteClaimFee, onFetchClaimWithdraw, claimsInLoading } = useWithdrawsProvider();
  const { selectedWallet } = useConnectWalletProvider();
  const { onToogleConnectExtension } = useSettingsProvider();
  const address = selectedWallet?.address;
  const descriptionId = useId();
  const feeStatus = useRef<HTMLParagraphElement>(null);
  const collectId = useId();
  function focusFee(event: MouseEvent<HTMLButtonElement>) {
    if (event.detail === 0 && document.activeElement === event.currentTarget) feeStatus.current?.focus();
  }
  const [attempt, setAttempt] = useState(0);
  const [quote, setQuote] = useState<CollectionReview | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const mounted = useRef(false);
  const sending = useRef(false);
  const [working, setWorking] = useState(false);
  const [leaves] = useState(() => group.items.map(targetLeaf));
  const sid = group.sid;
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setQuote(null); setFailure(null);
    const read = async () => {
      if (!address || submitted) return;
      if (!leaves.every((leaf): leaf is CollectionLeaf => leaf !== null)) throw Error();
      const q = await onQuoteClaimFee({ main: address, sid, leaves });
      if (!live) return;
      if (!q || q.main !== address || q.snapshotId !== sid || !depositInteger(q.available, 128) ||
        !/^(0|[1-9][0-9]*)$/.test(q.fee) || !Number.isInteger(q.decimals) || q.decimals < 0 || q.decimals > 38 ||
        !q.symbol || q.indexes.length !== leaves.length || q.indexes.some((index, i) => index !== leaves[i].index)) throw Error();
      const left = q.quotedAt + COLLECTION_FEE_AGE - Date.now();
      if (!(left > 0 && left <= COLLECTION_FEE_AGE)) throw Error();
      setQuote(q);
      timer = setTimeout(() => {
        if (!live) return;
        if (document.activeElement?.id === collectId) feeStatus.current?.focus();
        setQuote(null); setFailure(T.quoteFailed);
      }, left);
    };
    void read().catch(error => {
      if (live) setFailure(error instanceof Error && error.message === T.quoteChanged ? T.quoteChanged : T.quoteFailed);
    });
    return () => { live = false; clearTimeout(timer); };
  }, [address, sid, leaves, onQuoteClaimFee, attempt, submitted, collectId]);
  const short = quote ? BigInt(quote.fee) - BigInt(quote.available) : 0n;
  const busy = working || claimsInLoading.includes(group.sid);
  const submit = async () => {
    if (!selectedWallet || !address) { onToogleConnectExtension(true); return; }
    if (sending.current || busy || !quote || short > 0n) return;
    const age = Date.now() - quote.quotedAt;
    if (age < 0 || age >= COLLECTION_FEE_AGE) { setQuote(null); setFailure(T.quoteFailed); return; }
    sending.current = true; setWorking(true);
    try {
      await onFetchClaimWithdraw({ selectedWallet, sid: group.sid, review: quote,
        assetIds: group.items.flatMap(i => i.asset?.id ? [i.asset.id] : []), isCurrent: () => mounted.current });
    } finally {
      sending.current = false;
      if (mounted.current) { setWorking(false); setQuote(null); setSubmitted(true); }
    }
  };
  return <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-3">
    <div className="text-sm min-w-0">
      <div id={descriptionId}>
        {group.items.map((item, i) => <span key={i} className="mr-3 break-all">
          <span className="font-semibold">{item.amountText ?? UNKNOWN_FIGURE}</span>{" "}
          <span className="text-muted">{displaySymbol(item.asset?.ticker ?? item.asset?.symbol ?? item.asset?.id)}</span>
        </span>)}
        <p className="text-xs text-muted">{claimHint(group.items.length, venueNative?.symbol ?? "")}</p>
        {address && <p ref={feeStatus} role="status" tabIndex={-1}>
          {submitted ? T.afterReview : failure ?? (quote
            ? T.estimatedFee(unitsText(quote.fee, quote.decimals), quote.symbol)
            : T.readingFee)}
        </p>}
        {short > 0n && quote && <p role="status">{T.feeShort(unitsText(short, quote.decimals), quote.symbol)}</p>}
      </div>
      {address && (submitted || failure || short > 0n) && <Button size="sm" variant="secondary"
        aria-describedby={descriptionId} className="min-h-[44px]"
        onClick={event => {
          focusFee(event);
          setSubmitted(false); setQuote(null); setAttempt(a => a + 1);
        }}>{T.retryFee}</Button>}
    </div>
    <Button id={collectId} size="sm" variant="secondary" disabled={busy || (!!address && (!quote || short > 0n))}
      aria-describedby={descriptionId} className="min-h-[44px]"
      onClick={event => { focusFee(event); void submit(); }}>{busy ? T.collecting : !address ? T.connectToCollect : T.collectYourself}</Button>
  </div>;
}

export function ReadyToClaim({
  withdrawals,
}: {
  withdrawals: ReadonlyArray<{ snapshot_id?: unknown; status?: unknown; opensInMs?: number }> | null | undefined;
}) {
  const { selectedWallet } = useConnectWalletProvider();
  const state = claimState(withdrawals);
  if (state.kind === "none") return null;

  /*
    SETTLING IS NOT NOTHING. core's groupWithdrawsBySnapShotIds filters to READY
    before grouping, so a withdrawal still in flight is absent from its output.
    Rendering only that would show an empty panel to the person who just moved
    funds and is looking for them - the "app reports something it does not know"
    pattern, applied to money.
  */
  if (state.kind === "settling") {
    // The longest wait, and only when every send that is not held has one.
    const waits = (withdrawals ?? []).filter(w => isSettling(w.status) && !isHeld(w.status)).map(w => w.opensInMs);
    const wait = waits.length && waits.every(ms => ms !== undefined) ? Math.max(...waits as number[]) : null;
    return (
      <Card className="p-4 mb-4 flex items-start gap-3">
        <Spinner className="w-4 h-4 shrink-0 mt-0.5" />
        <div className="text-sm">
          <p className="font-semibold">
            {state.pending === 1 ? T.notReadyOne : T.notReadyMany(String(state.pending))}
          </p>
          {/*
            A dispute hold (venue ruling 82) says why in words, with no time or outcome. The held
            line only when every send is held; with some only not ready yet, both lines.
          */}
          <p className="text-muted text-xs mt-1">{state.held === state.pending ? T.held : T.wait}</p>
          {wait !== null && <p className="text-muted text-xs mt-1">{T.waitTime(aboutTime(wait))}</p>}
          {state.held > 0 && state.held < state.pending && (
            <p className="text-muted text-xs mt-1">{T.someHeld}</p>
          )}
        </div>
      </Card>
    );
  }

  /*
    NO WALLET IS A PRIOR STEP, NOT A REASON TO DISABLE (learnings 5.8, row two).

    This first shipped as a disabled Claim button with a line of text underneath
    telling the user to connect - which is the exact pattern that table entry
    exists to reject: "a disabled control that names a requirement still leaves
    the user to find the control that satisfies it". The faucet's "Select a
    token" button was fixed the same way, by making it OPEN the token dropdown.

    So the button stays live in both states and always does the next useful
    thing. Its label says which thing that is, so the click is never a surprise.
  */
  const needsWallet = !selectedWallet;

  return (
    <Card className="p-4 mb-4 flex flex-col gap-4">
      <div>
        <p className="font-semibold text-sm">
          {state.assetCount === 1 ? T.readyOne : T.readyMany(String(state.assetCount))}
        </p>
      </div>

      {state.groups.map(group => {
        const identity = JSON.stringify([selectedWallet?.address, group.sid, group.items.map(targetLeaf)]);
        return <CollectGroup key={identity} group={group} />;
      })}

      {/* Says WHY the wallet is needed, which the button label cannot carry.
          The button performs the step; this explains it. Deliberately not a
          second call to action - learnings 5.5 and connectCta.ts: the body gets
          one prompt, not two. */}
      {needsWallet && (
        <p className="text-xs text-muted">{T.needsWallet}</p>
      )}
    </Card>
  );
}
