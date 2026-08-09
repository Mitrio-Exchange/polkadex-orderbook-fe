import {
  bridgeCosts,
  gasExplanation,
  groupByPayer,
  type BridgeCostInput,
} from "@/lib/bridge/feeBreakdown";
import { num } from "@/lib/format";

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
export function BridgeFees(props: BridgeCostInput) {
  const costs = bridgeCosts(props);
  const groups = groupByPayer(costs.lines);
  const explanation = gasExplanation(costs.gas, props.assetTicker);

  return (
    <div className="flex flex-col gap-3">
      <div className="bg-surface-2 border border-border rounded-xl p-3 text-xs flex flex-col gap-3">
        {groups.map((group) => (
          <div key={group.payer} className="flex flex-col gap-1.5">
            <p className="text-[11px] uppercase tracking-wide text-muted/70">
              {group.heading}
            </p>
            {group.lines.map((line) => (
              <div key={line.label} className="flex flex-col gap-0.5">
                <div className="flex justify-between gap-3">
                  <span className="text-muted">{line.label}</span>
                  <span className="mono">
                    {line.amount === null ? (
                      // Never "0". An unquotable cost shown as a number is a
                      // number the user can act on, and it would be wrong.
                      <span className="text-muted">Shown by your wallet</span>
                    ) : (
                      `${num(line.amount, 6)} ${line.token}`
                    )}
                  </span>
                </div>
                {line.note && (
                  <p className="text-[11px] text-muted/80 max-w-prose">{line.note}</p>
                )}
              </div>
            ))}
          </div>
        ))}

        <div className="border-t border-border pt-2 flex justify-between gap-3">
          <span className="font-semibold">You receive</span>
          <span className="mono font-semibold">
            {num(costs.youReceive, 6)} {props.assetTicker}
          </span>
        </div>

        {costs.hasUnquotedCost && (
          // Says the total is partial rather than letting it look complete.
          <p className="text-[11px] text-muted/80">
            Your wallet&apos;s network fee is not included above - it is charged
            separately, in {props.sourceNativeTicker}.
          </p>
        )}
      </div>

      {explanation && (
        <p
          className={`text-xs max-w-prose ${
            costs.gas.state === "needs-gas" ? "text-down" : "text-muted"
          }`}
          // A blocker is an alert; a reassurance is not.
          role={costs.gas.state === "needs-gas" ? "alert" : undefined}
        >
          {explanation}
        </p>
      )}
    </div>
  );
}
