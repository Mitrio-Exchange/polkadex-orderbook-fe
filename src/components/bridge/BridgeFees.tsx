import { BRIDGE } from "@/copy/bridge";
import {
  type BridgeCosts,
  gasExplanation,
  groupByPayer,
} from "@/lib/bridge/feeBreakdown";
import { num } from "@/lib/format";

const displayAmount = (value: number, places = 6) =>
  value > 0 && value < 0.000001 ? BRIDGE.below("0.000001") : num(value, places);

export function feeDescription(id: string, { gas, lines }: BridgeCosts) {
  return [
    lines.some(line => line.payer === "from-the-amount") && `${id}-deduction`,
    lines.some(line => line.label === BRIDGE.bridgeOwnFee) && `${id}-bridge-fee`,
    id,
    gas.state === "needs-gas" && gas.hasSome && `${id}-shortfall`,
    gas.state !== "has-gas" && `${id}-guidance`,
  ].filter(Boolean).join(" ");
}

/**
 * The fee panel for a bridge.
 *
 * The decision - what the costs are, who pays them, and whether gas blocks - is
 * in `@/lib/bridge/feeBreakdown` and tested there. This renders it.
 *
 * The layout is the point. Costs are grouped BY WHO PAYS, not listed flat,
 * because a first bridge takes money from two different wallets in three
 * different tokens and a single column of numbers reads as being charged
 * several times for one thing.
 *
 * The gas explanation sits OUTSIDE the number panel, in prose. It is not a fee
 * to be scanned; it is the sentence that decides whether someone completes
 * their first bridge or closes the tab.
 */
export function BridgeFees({ summaryId, costs, assetTicker, sourceNativeTicker }: {
  summaryId: string;
  costs: BridgeCosts;
  assetTicker: string;
  sourceNativeTicker: string;
}) {
  const groups = groupByPayer(costs.lines);
  const explanation = gasExplanation(costs.gas, assetTicker);

  return (
    <section aria-label={BRIDGE.fees} className="flex flex-col gap-3">
      <div className="bg-surface-2 border border-border rounded-xl p-[12px] text-xs flex flex-col gap-3">
        {groups.map((group) => (
          <div key={group.payer} role="group" aria-labelledby={`${summaryId}-${group.payer}`}
            className="flex flex-col gap-1.5">
            <p id={`${summaryId}-${group.payer}`} className="text-xs uppercase tracking-wide text-muted">
              {group.heading}
            </p>
            {group.lines.map((line) => (
              <div key={line.label} className="flex flex-col gap-0.5"
                id={line.payer === "from-the-amount" ? `${summaryId}-deduction`
                  : line.label === BRIDGE.bridgeOwnFee ? `${summaryId}-bridge-fee` : undefined}>
                <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                  <span className="text-muted">{line.label}</span>
                  <span className="mono">
                    {line.amount === null ? (
                      // Never "0". An unquotable cost shown as a number is a
                      // number the user can act on, and it would be wrong.
                      <span className="text-muted">{line.certainty === "read-before-sending" ? BRIDGE.feeLater : BRIDGE.walletFee}</span>
                    ) : (
                      `${displayAmount(line.amount)} ${line.token}`
                    )}
                  </span>
                </div>
                {line.payer === "polkadex-account" && costs.gas.state === "needs-gas" && costs.gas.hasSome && (
                  <p id={`${summaryId}-shortfall`} className="text-xs text-muted">
                    {BRIDGE.extraNeeded(displayAmount(costs.gas.shortfall, 12), line.token)}
                  </p>
                )}
                {line.note && (
                  <p className="text-xs text-muted max-w-prose">{line.note}</p>
                )}
              </div>
            ))}
          </div>
        ))}

        <div id={summaryId} className="flex flex-col gap-3">
          <div className="border-t border-border pt-2 flex flex-wrap justify-between gap-x-3 gap-y-1">
            <span className="font-semibold">{BRIDGE.receive}</span>
            <span className="mono font-semibold">
              {displayAmount(costs.youReceive)} {assetTicker}
            </span>
          </div>

          {costs.hasUnquotedCost && (
            // Says the total is partial rather than letting it look complete.
            <p className="text-xs text-muted">
              {BRIDGE.extraFee(sourceNativeTicker)}
            </p>
          )}
        </div>
      </div>

      {explanation && (
        <p id={`${summaryId}-guidance`}
          className={`text-xs max-w-prose ${
            costs.gas.state === "needs-gas" ? "border-l-2 border-attention/45 pl-2 text-text" : "text-muted"
          }`}
          // A blocker is an alert; a reassurance is not.
          role={costs.gas.state === "needs-gas" ? "alert" : undefined}
        >
          {explanation}
        </p>
      )}
    </section>
  );
}
