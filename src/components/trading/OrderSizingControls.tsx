import { Fragment, useId, useState } from "react";
import { useFunds } from "@orderbook/core/hooks";
import type { Market } from "@orderbook/core/utils/orderbookService";
import { ORDER_OPTIONS as O } from "@/copy/orderOptions";
import { amountText } from "@/lib/trade/display";
import type { AdvancedDraft } from "@/lib/trade/draft";
import { advancedSizing, feeRate } from "@/lib/trade/advancedSizing";
import { draftTotal } from "@/lib/trade/priceDraft";
import { canSubmitAmount } from "@/lib/amount/amountInput";
import { canonicalAmountText } from "@/lib/amount/amountFormat";

type Props = {
  market: Market; draft: AdvancedDraft; connected: boolean;
  book: { asks: string[][]; bids: string[][] } | null;
  onAmount: (amount: string) => void;
};

const sizingFocus = "advanced-sizing-control focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text focus-visible:shadow-[0_0_0_4px_var(--focus)]";

// Add optional breaks only inside formatted amounts. Leave fee rates,
// unavailable states and the entire ticker untouched.
function groupedFigure(value: string) {
  const amount = /^(<?\d[\d,]*)(?:\.(\d+))?( .+)$/.exec(value);
  if (!amount) return value;
  const [, integer, fraction, unit] = amount;
  const parts = integer.split(",").map((part, i, all) => i < all.length - 1 ? part + "," : part);
  if (fraction) {
    parts[parts.length - 1] += ".";
    parts.push(...(fraction.match(/.{1,3}/g) ?? []));
  }
  parts[parts.length - 1] += unit;
  return parts.map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>);
}

function Figure({ label, value }: { label: string; value: string }) {
  return <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 text-xs text-muted">
    <span>{label}</span><span className="mono min-w-0 [overflow-wrap:anywhere]">{groupedFigure(value)}</span>
  </div>;
}

function FeeRate({ label, value, help }: { label: string; value: string; help: string }) {
  const helpId = useId();
  return <div role="group" aria-label={label} aria-describedby={helpId}>
    <Figure label={label} value={value} />
    <p id={helpId} className="mt-1 text-xs text-muted">{help}</p>
  </div>;
}

export function OrderSizingControls({ market, draft, book, connected, onAmount }: Props) {
  const funds = useFunds();
  const buy = draft.side === "Bid", limit = draft.type === "LIMIT";
  const pay = buy ? market.quoteAsset : market.baseAsset;
  const receive = buy ? market.baseAsset : market.quoteAsset;
  const available = connected && funds.tradingBalanceState === "ready"
    ? funds.balances.find(b => b.asset.id === pay.id)?.freeText ?? null : null;
  const sizing = advancedSizing(market, draft, available, book);
  const total = limit ? draftTotal(canonicalAmountText(draft.price), canonicalAmountText(draft.amount)) : sizing.total;
  const missingValue = !limit && canSubmitAmount(draft.amount) ? O.unknown : "-";
  const [picked, setPicked] = useState<{ percent: number; amount: string; context: string } | null>(null);
  const context = JSON.stringify([draft.side, draft.type, draft.price, available]);
  const warningId = useId();
  const canSize = sizing.quantityFor(100) !== null;
  const current = picked?.context === context && picked.amount === draft.amount &&
    (picked.amount !== "" || canSize) &&
    (sizing.quantityFor(picked.percent) ?? "") === draft.amount ? picked : null;
  // A cleared draft or a recovered book must not bring back an obsolete choice.
  if (picked && !current) setPicked(null);
  const tooSmall = current && current.percent > 0 && !current.amount;
  const pick = (percent: number) => {
    const amount = sizing.quantityFor(percent) ?? "";
    setPicked({ amount, percent, context });
    onAmount(amount);
  };
  const fee = (text: string | null) => text === null ? O.unknown : amountText(text, receive.decimal) + " " + receive.ticker;
  return <>
    <div data-order-sizing className="flex flex-col gap-2 max-lg:mb-[var(--sizing-notice-space,0px)]">
      <Figure label={O.available} value={available === null ? O.unknown : amountText(available, pay.decimal) + " " + pay.ticker} />
      <div role="group" aria-label={O.share} className="advanced-shares grid grid-cols-4 gap-1">
        {[25, 50, 75, 100].map(p => <button type="button" key={p} disabled={sizing.quantityFor(p) === null} onClick={() => pick(p)}
          className={`min-h-[44px] min-w-[44px] whitespace-nowrap rounded border border-border py-1 text-xs enabled:border-muted enabled:hover:border-text disabled:opacity-40 ${sizingFocus}`}>{p}%</button>)}
      </div>
      <input type="range" min={0} max={100} step={1} aria-label={O.share} aria-valuetext={(current?.percent ?? sizing.percent) + "%"}
        value={current?.percent ?? sizing.percent} disabled={!canSize}
        aria-describedby={tooSmall ? warningId : undefined}
        onChange={e => pick(e.currentTarget.valueAsNumber)}
        className={`min-h-[44px] w-full order-share ${sizingFocus}`} />
      {tooSmall && <p id={warningId} role="status" className="text-xs text-muted">{O.smallShare}</p>}
    </div>
    <Figure label={limit ? O.limitValue : O.estimatedValue}
      value={total === null ? missingValue : amountText(total, 38) + " " + market.quoteAsset.ticker} />
    {!limit && <p className="text-xs text-muted">{O.bookEstimate}</p>}
    <FeeRate label={O.maker} value={feeRate(market.makerFeeBps) ?? O.unknown} help={O.makerHelp} />
    <FeeRate label={O.taker} value={feeRate(market.takerFeeBps) ?? O.unknown} help={O.takerHelp} />
    {limit && (!draft.tif || draft.tif === "gtc") && <Figure label={O.makerEstimate} value={fee(sizing.makerFee)} />}
    {(!limit || !draft.postOnly) && <Figure label={O.takerEstimate} value={fee(sizing.takerFee)} />}
  </>;
}
