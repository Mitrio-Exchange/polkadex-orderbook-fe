import { useResultBalances } from "@orderbook/core/hooks/useResultBalances";
import { useSigningGate } from "@/lib/account/useSigningGate";
import { UnlockModal } from "@/components/account/UnlockModal";
import { ResultBalanceError, type ResultBalanceTarget } from "@/lib/trade/resultBalances";
import { RESULT_BALANCES as T } from "@/copy/resultBalances";
import { amountText } from "@/lib/trade/display";
import { displayPlaces } from "@/config/display";

/** A checked snapshot, separate from both the order reply and live balance caches. */
export function ResultBalances({ target }: { target: ResultBalanceTarget }) {
  const { query, sameOwner, refresh } = useResultBalances(target);
  const gate = useSigningGate();
  const reason = query.error instanceof ResultBalanceError ? query.error.reason : "failed";
  const checking = query.isPending || query.isFetching;
  return (
    <section aria-label={T.title} className="w-full rounded-xl border border-border p-4 text-left text-sm">
      <h3 className="font-semibold">{T.title}</h3>
      {!sameOwner ? <p className="text-muted mt-2">{T.changed}</p> : <>
        {checking ? <p className="text-muted mt-2">{T.loading}</p> : query.isError ?
          <p className="text-muted mt-2">{T[reason]}</p> : <>
            <p className="text-xs text-muted mt-1">{T.detail}</p>
            {query.data?.rows.map((row) => <dl key={row.assetId} className="mt-3">
              {(["free", "reserved"] as const).map((kind) => <div key={kind} className="flex justify-between gap-3">
                <dt className="text-muted">{T[kind]}</dt>
                <dd className="mono text-right break-all">{amountText(row[kind], displayPlaces(row.ticker, row.decimals), "down")} {row.ticker}</dd>
              </div>)}
            </dl>)}
          </>}
        {!checking && <button type="button" className="mt-3 text-accent-2 underline" onClick={() => {
          if (query.isError && reason === "locked") void gate.run(refresh);
          else void refresh();
        }}>{query.isError && reason === "locked" ? T.unlock : T.retry}</button>}
        {gate.blocked && <p className="text-muted mt-2">{gate.blocked}</p>}
        <UnlockModal open={!!gate.unlockFor} account={gate.pair} purpose={T.purpose} onClose={gate.onDismiss} onUnlocked={gate.onUnlocked} />
      </>}
    </section>
  );
}
