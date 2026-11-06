import { useState } from "react";
import type { Market } from "@orderbook/core/utils/orderbookService";
import type { AdvancedDraft, SimpleDraft } from "@/lib/trade/draft";
import { priceDraft } from "@/lib/trade/priceDraft";
import { normaliseTypedAmount } from "@/lib/amount/typedAmount";
import { amountText } from "@/lib/trade/display";
import { PRICE_DRAFT as T } from "@/copy/priceDraft";
import { Button, Input } from "@/ui";
import { Sheet } from "@/ui/Sheet";

/** Review an unsent conversion. This component has no signing or network path. */
export function SetPriceHandoff({ market, source, replaces, onClose, onApply }: {
  market: Market | undefined; source: SimpleDraft; replaces: boolean;
  onClose: () => void; onApply: (draft: AdvancedDraft) => void;
}) {
  const [typed, setTyped] = useState(source.typed);
  const [price, setPrice] = useState("");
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
      <p className="text-sm text-muted">{T.intro}</p>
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
      {problem && <p role="alert" className="text-sm text-down">{problem}</p>}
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
        <p>{T.source} {T.edits}</p>
        {replaces && <p role="status">{T.replace}</p>}
        <p>{T.noSend}</p>
      </div>
      <Button full disabled={result.kind !== "ready"} onClick={() => { if (result.kind === "ready") onApply(result.draft); }}>{T.apply}</Button>
      <Button full variant="secondary" onClick={onClose}>{T.back}</Button>
    </div>
  </Sheet>;
}
