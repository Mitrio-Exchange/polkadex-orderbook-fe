import { useWithdrawsProvider } from "@orderbook/core/providers/user/withdrawsProvider";
import { useConnectWalletProvider } from "@orderbook/core/providers/user/connectWalletProvider";

import { Button, Card, Spinner } from "@/ui";
import { num } from "@/lib/format";
import { CHAIN } from "@/config/brand";
import { displaySymbol } from "@/lib/chain/displaySymbol";
import { claimState, claimHint, type ClaimItem } from "@/lib/wallet/claims";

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
            {state.pending === 1 ? "A withdrawal is settling" : `${state.pending} withdrawals are settling`}
          </p>
          <p className="text-muted text-xs mt-1">
            The engine is processing {state.pending === 1 ? "it" : "them"}. Once
            settled you will be able to claim {state.pending === 1 ? "it" : "them"}
            {" "}here, which releases the funds to your funding account.
          </p>
        </div>
      </Card>
    );
  }

  const disabled = !selectedWallet;

  return (
    <Card className="p-4 mb-4 flex flex-col gap-4">
      <div>
        <p className="font-semibold text-sm">
          {state.assetCount === 1 ? "1 withdrawal is ready to claim" : `${state.assetCount} withdrawals are ready to claim`}
        </p>
        <p className="text-muted text-xs mt-1">
          {claimHint(state.assetCount, displaySymbol(CHAIN.nativeAssetId))}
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
            <Button
              size="sm"
              disabled={busy || disabled}
              onClick={() =>
                onFetchClaimWithdraw({
                  selectedWallet,
                  sid: g.sid,
                  assetIds: g.items
                    .map((it) => it.asset?.id)
                    .filter((x): x is string => typeof x === "string"),
                })
              }
            >
              {busy ? "Claiming..." : "Claim"}
            </Button>
          </div>
        );
      })}

      {/* Named before the button rather than after a failed signature: someone
          who has just emptied their trading balance is exactly the person who
          may not hold the token this transaction needs. */}
      {disabled && (
        <p className="text-xs text-muted">
          Connect your funding wallet to claim - it signs the transaction that
          releases the funds.
        </p>
      )}
    </Card>
  );
}
