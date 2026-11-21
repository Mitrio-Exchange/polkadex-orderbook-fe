import { useWithdrawsProvider } from "@orderbook/core/providers/user/withdrawsProvider";
import { useConnectWalletProvider } from "@orderbook/core/providers/user/connectWalletProvider";
import { useSettingsProvider } from "@orderbook/core/providers/public/settings";

import { Button, Card, Spinner } from "@/ui";
import { num } from "@/lib/format";
import { venueNative } from "@/config/venue";
import { displaySymbol } from "@/lib/chain/displaySymbol";
import { claimState, claimHint, type ClaimItem } from "@/lib/wallet/claims";
import { COLLECT as T } from "@/copy/collect";

/**
 * The second half of a withdrawal.
 *
 * Moving trading -> funding takes two actions. `useWithdraw` posts a signed
 * payload to the matching engine, which queues it into a snapshot; the funds
 * are released only when `ocex.claimWithdraw(sid)` is submitted. Until this
 * component existed the app did the first and had no way to do the second:
 * `WithdrawsProvider` was never mounted and nothing called the claim path, so
 * withdrawn money sat claimable and unreachable while the success toast said it
 * "will be credited in a few minutes".
 *
 * IT LIVES IN ACTIVITY, NOT ON A PAGE OF ITS OWN. Backlog E5-S6 is explicit
 * about that: a claim screen nobody navigates to is how this stayed invisible.
 * It appears beside the withdrawals the user came to look at.
 *
 * ONE BUTTON PER SNAPSHOT, NOT PER ASSET. `claimWithdraw` takes a snapshot id
 * and releases everything queued in it. A button per asset would imply a choice
 * that does not exist and charge several fees for one transaction.
 */
export function ReadyToClaim({
  withdrawals,
}: {
  withdrawals: ReadonlyArray<{ snapshot_id?: unknown; status?: unknown }> | null | undefined;
}) {
  const { onFetchClaimWithdraw, claimsInLoading } = useWithdrawsProvider() as {
    onFetchClaimWithdraw: (a: {
      selectedWallet: unknown;
      sid: number;
      assetIds?: string[];
    }) => Promise<void>;
    claimsInLoading?: number[];
  };
  const { selectedWallet } = useConnectWalletProvider() as { selectedWallet?: unknown };
  const { onToogleConnectExtension } = useSettingsProvider() as {
    onToogleConnectExtension: (open: boolean) => void;
  };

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
        <p className="text-muted text-xs mt-1">
          {/* A claim is a transaction on the venue's chain, paid in its native token. */}
          {claimHint(state.assetCount, venueNative?.symbol ?? "")}
        </p>
      </div>

      {state.groups.map((g) => {
        const busy = (claimsInLoading ?? []).includes(g.sid);
        return (
          <div
            key={g.sid}
            className="flex items-center justify-between gap-4 border-t border-border pt-3"
          >
            <div className="text-sm min-w-0">
              {g.items.map((it: ClaimItem, i: number) => (
                <span key={i} className="mr-3 whitespace-nowrap">
                  <span className="font-semibold">{num(Number(it.amount), 6)}</span>{" "}
                  <span className="text-muted">
                    {displaySymbol(it.asset?.ticker ?? it.asset?.symbol ?? it.asset?.id)}
                  </span>
                </span>
              ))}
            </div>
            {/* Secondary: the network is sending these (ruling 74); collecting by hand is the fallback. */}
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => {
                if (needsWallet) {
                  onToogleConnectExtension(true);
                  return;
                }
                onFetchClaimWithdraw({
                  selectedWallet,
                  sid: g.sid,
                  assetIds: g.items
                    .map((it) => it.asset?.id)
                    .filter((x): x is string => typeof x === "string"),
                });
              }}
            >
              {busy ? T.collecting : needsWallet ? T.connectToCollect : T.collectYourself}
            </Button>
          </div>
        );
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
