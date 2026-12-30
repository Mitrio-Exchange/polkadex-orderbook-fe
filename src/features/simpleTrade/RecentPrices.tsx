import { useId } from "react";
import { useRecentPrices } from "@orderbook/core/hooks/useRecentPrices";
import { CHART_COPY } from "@/copy/chart";
import { RECENT_PRICES as T } from "@/copy/recentPrices";
import { recentPricePlot } from "@/lib/chart/recentPrices";
import { amountText } from "@/lib/trade/display";

const timeText = (at: number) => new Date(at).toISOString().replace("T", " ").replace(/\.\d{3}Z$/, " UTC");

export function RecentPrices({ marketId, base, quote }: { marketId: string; base: string; quote: string }) {
  const { state, data, busy, missingMarket, stale, checking, refresh } = useRecentPrices(marketId);
  const id = useId();
  const warning = stale ? id + "-status" : undefined;
  const points = state === "ready" ? data!.points : [];
  const plot = recentPricePlot(points);
  const low = points.reduce<typeof points[number] | null>((a, p) => !a || BigInt(p.units) < BigInt(a.units) ? p : a, null);
  const high = points.reduce<typeof points[number] | null>((a, p) => !a || BigInt(p.units) > BigInt(a.units) ? p : a, null);
  const times = points.map((p) => p.at);
  const price = (text: string) => `${amountText(text, 38)} ${quote}`;

  return <section aria-labelledby={`${id}-title`} className="min-w-0 border-y border-border py-3 text-xs space-y-2">
    <div className="flex items-center justify-between gap-2">
      <h2 id={`${id}-title`} className="font-semibold text-sm">{T.title}</h2>
      <button type="button" className="trade-focus md:scroll-mt-[min(40dvh,calc(6rem+5px))] max-md:scroll-mb-[calc(40dvh+5px)] text-muted underline underline-offset-4 min-h-[44px] py-1 aria-disabled:opacity-60"
        aria-describedby={warning} aria-disabled={checking || busy} onClick={refresh}>{checking ? T.checking : T.refresh}</button>
    </div>
    <div id={id + "-status"} role="status">
      {state === "loading" && <p>{T.loading}</p>}
      {state === "failed" && !missingMarket && <p>{busy ? CHART_COPY.busy : T.failed}</p>}
      {state === "empty" && <p>{T.empty}</p>}
      {state === "ready" && stale && <p className="font-semibold">{busy ? CHART_COPY.paused : T.stale}</p>}
      {missingMarket && <p>{T.missingMarket}</p>}
    </div>
    {points.length > 0 && <>
      <div className="flex justify-between gap-3 text-muted">
        <span className="min-w-0 break-words">{T.low}: {price(low!.price)}</span>
        <span className="min-w-0 break-words text-right">{T.high}: {price(high!.price)}</span>
      </div>
      <svg role="img" aria-labelledby={`${id}-chart`} aria-describedby={[`${id}-spacing`, `${id}-limits`, warning].filter(Boolean).join(" ")}
        viewBox="0 0 300 100" className="w-full h-16 text-text" preserveAspectRatio="none">
        <title id={`${id}-chart`}>{T.chart}</title>
        {plot.length > 1 && <polyline points={plot.map((p) => `${p.x},${p.y}`).join(" ")}
          fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />}
        <circle cx={plot[plot.length - 1].x} cy={plot[plot.length - 1].y} r="3" fill="currentColor" />
      </svg>
      <div className="flex justify-between text-muted"><span>{T.older}</span><span>{T.newer}</span></div>
      {points.length === 1 && <p>{T.single}</p>}
      <p id={`${id}-spacing`} className="text-muted">{T.spacing}</p>
      <dl className="text-muted">
        <dt>{T.range}</dt>
        <dd>{T.from} <time dateTime={new Date(Math.min(...times)).toISOString()}>{timeText(Math.min(...times))}</time></dd>
        <dd>{T.to} <time dateTime={new Date(Math.max(...times)).toISOString()}>{timeText(Math.max(...times))}</time></dd>
      </dl>
    </>}
    <p id={`${id}-limits`} className="text-muted">{T.limited}</p>
    <details className="text-muted">
      <summary className="cursor-pointer min-h-[44px] py-3">{T.details}</summary>
      <div className="space-y-2 pt-2">
        <p>{T.source}</p><p>{T.rounded}</p>
        {data && <p>{T.checked}: <time dateTime={new Date(data.checkedAt).toISOString()}>{timeText(data.checkedAt)}</time></p>}
        {points.length > 0 && <table aria-label={T.table} className="w-full table-fixed text-left">
          <caption className="text-left pb-2">{T.table} ({base}/{quote})</caption>
          <thead><tr><th scope="col">{T.time}</th><th scope="col">{T.price}</th></tr></thead>
          <tbody>{points.slice(-10).reverse().map((point, i) => <tr key={i}>
            <td className="align-top py-1 pr-2 break-words"><time dateTime={new Date(point.at).toISOString()}>{timeText(point.at)}</time></td>
            <td className="align-top py-1 break-words mono">{price(point.price)}</td>
          </tr>)}</tbody>
        </table>}
      </div>
    </details>
  </section>;
}
