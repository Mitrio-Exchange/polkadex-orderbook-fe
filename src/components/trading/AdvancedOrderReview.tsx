import type { AdvancedReview } from "@/lib/trade/advancedReview";
import { ORDER_OPTIONS as O } from "@/copy/orderOptions";
import { PRICED_ORDER as P } from "@/copy/pricedOrder";
import { SIMPLE_TRADE as S } from "@/copy/simpleTrade";
import { Button } from "@/ui";
import { Sheet } from "@/ui/Sheet";
import { OrderReadinessStatus } from "./OrderReadinessStatus";
import type { OrderReadinessView } from "@orderbook/core/hooks/useOrderReadiness";

type Props = { review: AdvancedReview; stale: boolean; busy: boolean; blocked: string | null; readiness: OrderReadinessView;
  onBack: () => void; onRefresh: () => void; onConfirm: () => void; canRefresh: boolean };

export function AdvancedOrderReview({ review, stale, busy, blocked, readiness, onBack, onRefresh, onConfirm, canRefresh }: Props) {
  const { order, total } = review;
  const { baseAsset: base, quoteAsset: quote } = order.market;
  const buy = order.side === "Bid", limit = order.orderType === "LIMIT";
  const feeCoin = buy ? base.ticker : quote.ticker;
  const figure = (value: string | null, coin: string) => value === null ? O.unknown : value + " " + coin;
  return <Sheet open label={O.reviewTitle} onClose={busy ? undefined : onBack}>
    <div className="grid gap-3 max-h-[75dvh] overflow-auto [overflow-wrap:anywhere]">
      <h2 className="text-lg font-semibold">{O.reviewTitle}</h2>
      <p>{buy ? S.buyButton(base.ticker) : S.sellButton(base.ticker)}</p>
      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-2 gap-y-1 text-sm [&>dd]:mb-2 sm:[&>dd]:mb-0">
        <dt>{O.type}</dt><dd>{limit ? O.limit : O.market}</dd>
        <dt>{P.quantity}</dt><dd>{figure(order.amount, base.ticker)}</dd>
        {limit && <><dt>{P.price}</dt><dd>{figure(order.price, quote.ticker)}</dd></>}
        <dt>{limit ? O.limitValue : O.estimatedValue}</dt><dd>{figure(total, quote.ticker)}</dd>
        {limit && order.tif === "gtc" && <><dt>{O.makerEstimate}</dt><dd>{figure(review.makerFee, feeCoin)}</dd></>}
        {!order.postOnly && <><dt>{O.takerEstimate}</dt><dd>{figure(review.takerFee, feeCoin)}</dd></>}
        <dt>{O.tif}</dt><dd>{O.tifs[order.tif ?? "ioc"]}</dd>
        {order.postOnly && <><dt>{O.postOnly}</dt><dd>{O.on}</dd></>}
        {limit && order.tif === "gtc" && <><dt>{O.expires}</dt><dd>{order.expiresAtMs ? new Date(order.expiresAtMs).toLocaleString() : O.expiries.never}</dd></>}
      </dl>
      {!limit && <p className="text-sm text-muted">{O.marketRisk}</p>}
      <OrderReadinessStatus readiness={readiness} />
      {blocked && <p role="alert">{blocked}</p>}
      {stale && <p role="alert">{O.checkAgain}</p>}
      {stale ? <Button className="min-h-[44px]" disabled={busy || !canRefresh} onClick={onRefresh}>{O.refreshReview}</Button>
        : <Button className="min-h-[44px]" disabled={busy || !readiness.ready} onClick={onConfirm}>{O.place}</Button>}
      <Button className="min-h-[44px]" variant="secondary" disabled={busy} onClick={onBack}>{S.back}</Button>
    </div>
  </Sheet>;
}
