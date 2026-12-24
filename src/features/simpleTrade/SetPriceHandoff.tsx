import { useState, type ReactNode } from "react";
import type { Market } from "@orderbook/core/utils/orderbookService";
import type { AdvancedDraft, SimpleDraft } from "@/lib/trade/draft";
import { priceDraft, type PriceDraft } from "@/lib/trade/priceDraft";
import { normaliseTypedAmount } from "@/lib/amount/typedAmount";
import { amountText } from "@/lib/trade/display";
import { PRICE_DRAFT as T } from "@/copy/priceDraft";
import { PRICED_ORDER as P } from "@/copy/pricedOrder";
import { Button, Input } from "@/ui";
import { Sheet } from "@/ui/Sheet";

/** Edit an unsent conversion. Signing belongs to the separate review controller. */
export function SetPriceHandoff({ market, source, replaces, onClose, onApply, initialPrice = "", onReview, tradeControls, reviewDisabled }: {
  market: Market | undefined; source: SimpleDraft; replaces: boolean;
  onClose: () => void; onApply: (draft: AdvancedDraft) => void;
  initialPrice?: string; reviewDisabled?: (draft: Extract<PriceDraft, { kind: "ready" }> | null) => boolean;
  tradeControls?: (draft: Extract<PriceDraft, { kind: "ready" }> | null) => ReactNode;
  onReview?: (draft: Extract<PriceDraft, { kind: "ready" }>, input: { typed: string; price: string }) => void;
}) {
  const [typed, setTyped] = useState(source.typed);
  const [price, setPrice] = useState(initialPrice);
  const buy = source.side === "buy";
  const base = market?.baseAsset.ticker ?? "", quote = market?.quoteAsset.ticker ?? "";
  const payCoin = buy ? quote : base;
  const amountLabel = market ? (buy ? T.buyAmount : T.sellAmount)(payCoin) : T.unknownAmount;
  const priceLabel = market ? T.price(base, quote) : T.unknownPrice;
  const result = market ? priceDraft({ market, side: source.side,
    amount: typed.length <= 100 ? normaliseTypedAmount(typed) ?? "" : "",
    price: price.length <= 100 ? normaliseTypedAmount(price) ?? "" : "" }) : { kind: "details" as const };
  const problem = result.kind === "details" ? T.detailsError
    : result.kind === "amount" && typed.trim() ? T.amountError
    : result.kind === "price" && price.trim() ? T.priceError
    : result.kind === "step" ? T.stepError : result.kind === "large" ? T.largeError
    : result.kind === "small" ? T.smallError(amountText(result.minimum, 38, "up"), payCoin) : null;
  const figure = (value: string, coin: string) => `${amountText(value, 38, "down")} ${coin}`;

  return <Sheet open label={T.title} onClose={onClose}>
    <div className="flex flex-col gap-4 max-h-[75dvh] overflow-y-auto overscroll-contain [overflow-wrap:anywhere]">
      <h2 className="text-lg font-semibold">{T.title}</h2>
      <p className="text-sm text-muted">{onReview ? P.intro : T.intro}</p>
      <label className="flex flex-col gap-1 text-sm">
        {amountLabel}
        <Input aria-label={amountLabel} inputMode="decimal" value={typed} autoFocus={!source.typed.trim()}
          onChange={e => setTyped(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {priceLabel}
        <Input aria-label={priceLabel} inputMode="decimal" value={price} autoFocus={!!source.typed.trim()}
          onChange={e => setPrice(e.target.value)} />
      </label>
      {problem && <p role="alert" className="text-sm text-failure">{problem}</p>}
      {result.kind === "ready" && <section aria-label={T.preview} aria-live="polite" className="flex flex-col gap-2">
        <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 text-sm">
          <dt>{buy ? T.pay : T.sell}</dt><dd className="mono text-right">{figure(result.pay, payCoin)}</dd>
          <dt>{buy ? T.quantity : T.value}</dt><dd className="mono text-right">{buy ? figure(result.draft.amount, base) : figure(result.value, quote)}</dd>
          <dt>{T.left}</dt><dd className="mono text-right">{figure(result.left, payCoin)}</dd>
        </dl>
        <p className="text-xs text-muted">{T.rounding}</p>
      </section>}
      <div className="space-y-2 text-sm text-muted">
        <p>{buy ? T.buyRule : T.sellRule}</p>
        <p>{T.timing}</p>
        <p>{T.fees}</p>
        {!onReview && <p>{T.source} {T.edits}</p>}
        {!onReview && replaces && <p role="status">{T.replace}</p>}
        <p>{onReview ? P.noSend : T.noSend}</p>
      </div>
      {tradeControls?.(result.kind === "ready" ? result : null)}
      {onReview && <Button full disabled={result.kind !== "ready" || reviewDisabled?.(result.kind === "ready" ? result : null)} onClick={() => {
        if (result.kind === "ready") onReview(result, { typed, price });
      }}>{P.review}</Button>}
      {onReview && <div className="text-xs text-muted space-y-1"><p>{P.advanced}</p>{replaces && <p role="status">{P.replace}</p>}</div>}
      <Button full variant={onReview ? "secondary" : "primary"} disabled={result.kind !== "ready"} onClick={() => { if (result.kind === "ready") onApply(result.draft); }}>{T.apply}</Button>
      <Button full variant="secondary" onClick={onClose}>{T.back}</Button>
    </div>
  </Sheet>;
}
