import { toFullPrecision } from "@/format/display";
import { TRADE_VIEW } from "@/copy/tradeView";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  createChartEx,
  type Time,
  type TimeScaleOptions,
  type CandlestickData,
  type WhitespaceData,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";

import { Card, Button, Spinner, cn } from "@/ui";
import {
  RESOLUTIONS,
  DEFAULT_RESOLUTION,
  CHART_COPY,
  chartView,
  splitTickerPair,
  initialWindow,
  pollWindow,
  mergeBars,
  nextPollDelay,
  pricePrecision,
  resolutionMs,
  type Bar,
  type Resolution,
} from "@/lib/chart/udf";
import { chartConfigured, fetchHistory } from "@/lib/chart/datafeed";
import { ChartTimeAxis, utcTick } from "@/lib/chart/timeAxis";
import { chartColors, chartThemeOptions, candleColors } from "@/lib/chart/theme";

function CandleCloses({ bars, market, interval, quote, warning }: {
  bars: Bar[]; market: string; interval: string; quote: string; warning?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={event => setOpen(event.currentTarget.open)}
      className="border-t border-border text-xs [overflow-wrap:anywhere]">
      <summary className="trade-focus-inset cursor-pointer min-h-[44px] px-[8px] py-2 font-semibold hover:bg-surface-2">
        {CHART_COPY.closes}
      </summary>
      {open && (
        <div role="region" tabIndex={0} aria-label={`${CHART_COPY.closes} ${market} ${interval}`} aria-describedby={warning}
          className="trade-focus-inset max-h-[50dvh] overflow-y-auto px-[8px] pb-1 tabular-nums">
          <div className="font-semibold">
            {market.trim().slice(0, -quote.length)}<wbr />{quote} {interval}
          </div>
          <div className="text-muted">{CHART_COPY.start}</div>
          <dl>
            {bars.slice().reverse().map(bar => {
              const start = new Date(bar.time * 1000).toISOString();
              return (
                <div key={bar.time} className="flex flex-wrap justify-between gap-x-2 border-t border-border py-1">
                  <dt className="text-muted"><time dateTime={start}>{start.slice(0, 19).replace("T", " ")}</time></dt>
                  <dd className="font-semibold">{toFullPrecision(bar.close)} {quote}</dd>
                </div>
              );
            })}
          </dl>
        </div>
      )}
    </details>
  );
}

/**
 * The price chart (E12-S6).
 *
 * Replaces a placeholder that printed "Connect the TradingView datafeed (or
 * lightweight-charts) for live candles" on the trading screen - an instruction
 * to a developer, shown to every trader (learnings 1.1).
 *
 * Every decision about the data lives in `lib/chart/udf.ts` with its tests.
 * This file is the wiring: one fetch per market and interval, a poll for the
 * live bar, and the library.
 *
 * `marketName` must be the ENGINE ticker pair (`Market.name`, "PDEX/USDT"):
 * not the id, which the feed 404s on, and not the display pair, which may show
 * a different symbol from the one the feed knows (displaySymbol.ts).
 */
export function PriceChart({ marketName }: { marketName: string | null | undefined }) {
  const configured = chartConfigured();
  const [resolution, setResolution] = useState<Resolution>(DEFAULT_RESOLUTION);
  const [bars, setBars] = useState<Bar[]>([]);
  // A prop or range change can commit before the request effect clears the old bars.
  const [source, setSource] = useState({ marketName, resolution });
  const sameSource = source.marketName === marketName && source.resolution === resolution;
  const [loading, setLoading] = useState(false);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [error, setError] = useState<"busy" | "failed" | "unlisted" | null>(null);
  const errorId = useId();
  // A new interval needs its own bars but shares the feed's retry deadline.
  const rateLimit = useRef({ until: 0, backoffMs: 0 });
  const [reloadKey, setReloadKey] = useState(0);

  const view = chartView({ configured, marketName, loading: loading || !sameSource,
    error: sameSource ? error : null, bars: sameSource ? bars : [], loadedOnce });
  const pair = splitTickerPair(marketName);

  /* ---------------- data: first load, then poll ---------------- */

  useEffect(() => {
    // The name alone decides: an earlier market the feed did not list must not stop this one.
    if (!configured || !marketName || !splitTickerPair(marketName)) return;

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | null = null;
    let inFlight = false;
    const remaining = rateLimit.current.until - Date.now();
    let backoffMs = remaining > 0 ? rateLimit.current.backoffMs : 0;
    let stopped = false;
    // A short update cannot establish whether the full history was empty.
    let coveredUntil: number | null = null;

    setSource({ marketName, resolution });
    setBars([]);
    setError(remaining > 0 ? "busy" : null);
    setLoadedOnce(false);
    setLoading(remaining <= 0);

    const schedule = (delay: number) => {
      if (stopped) return;
      timer = setTimeout(tick, delay);
    };

    /*
      The poll. Three properties kept from OFE because each was a real incident:
      nothing while the tab is hidden (the feed is capped at 100k requests a
      month for everyone), never two requests at once (a 45s reply behind a 15s
      poll stacks up), and a 429 backs off instead of retrying at full rate.
    */
    const tick = async (first = false) => {
      timer = null;
      if (stopped) return;
      if (!first && document.visibilityState !== "visible") {
        schedule(nextPollDelay({ resolution, previousBackoffMs: backoffMs, status: null }).delayMs);
        return;
      }
      inFlight = true;
      const now = Date.now();
      const recent = pollWindow(resolution, now);
      const range = coveredUntil === null || recent.fromMs > coveredUntil ? initialWindow(resolution, now) : recent;
      const result = await fetchHistory({ marketName, resolution, ...range, signal: controller.signal });
      inFlight = false;
      if (stopped) return;

      setLoading(false);
      setLoadedOnce(true);
      // The feed answered that it has no such market. Asking again cannot change that, and every
      // request counts against the feed's shared monthly cap.
      if (result.kind === "unlisted" && coveredUntil === null) { setError("unlisted"); return; }
      if (result.kind === "unlisted") setError("failed");
      else if (result.kind === "error") {
        // chartView keeps any existing bars visible while the warning is shown.
        console.warn(result.message);
        setError(result.status === 429 ? "busy" : "failed");
      } else {
        coveredUntil = range.toMs;
        setError(null);
        if (result.kind === "bars") setBars(current => mergeBars(current, result.bars));
      }
      const next = nextPollDelay({ resolution, previousBackoffMs: backoffMs, status: result.status });
      backoffMs = next.backoffMs;
      rateLimit.current = { until: backoffMs ? Date.now() + next.delayMs : 0, backoffMs };
      schedule(next.delayMs);
    };

    // Coming back to the tab should not wait out a stale timer.
    const onVisible = () => {
      if (document.visibilityState === "visible" && timer && !inFlight && !backoffMs) {
        clearTimeout(timer);
        schedule(0);
      }
    };
    document.addEventListener("visibilitychange", onVisible);

    if (remaining > 0) schedule(remaining);
    else void tick(true);

    return () => {
      stopped = true;
      controller.abort();
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [configured, marketName, resolution, reloadKey]);

  /* ---------------- the library ---------------- */

  const selectedInterval = useRef<HTMLButtonElement>(null);
  const retryPanel = useRef<HTMLDivElement | null>(null);
  // Automatic recovery can remove Try again while the user is still on it.
  const trackRetry = useCallback((panel: HTMLDivElement | null) => {
    if (!panel && retryPanel.current?.contains(document.activeElement)) {
      selectedInterval.current?.focus();
    }
    retryPanel.current = panel;
  }, []);

  const textMeasure = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);

  // Create once. The container is always mounted, so the chart survives state
  // changes and only its data is swapped.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const read = (name: string) =>
      getComputedStyle(document.documentElement).getPropertyValue(name);
    const colors = chartColors(read);

    // Canvas text does not inherit rem sizes. Reserve plot space for long
    // prices on narrow cards, with full-size values available under the chart.
    // Eleven em covers the long fractional scale and an HH:MM tick.
    const axisSize = () => {
      const root = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const room = el.clientWidth ? Math.floor(el.clientWidth / 11) : Infinity;
      return Math.max(12, Math.min(Math.round(root * 0.75), room));
    };
    let fontSize = axisSize();
    const theme = chartThemeOptions(colors);
    // Leave room after the latest candle for its time. Keep the chosen
    // window as the price axis grows without restricting horizontal panning.
    const timeScale: Partial<TimeScaleOptions> = {
      ...theme.timeScale, timeVisible: true, secondsVisible: false,
      tickMarkFormatter: utcTick, lockVisibleTimeRangeOnResize: true, rightOffset: 2,
    };
    const axis = new ChartTimeAxis(() => fontSize);
    const chart = createChartEx<Time, ChartTimeAxis>(el, axis, {
      localization: { dateFormat: "dd MMM 'yy" },
      autoSize: true,
      ...theme,
      rightPriceScale: { ...theme.rightPriceScale, entireTextOnly: true, scaleMargins: { top: 0.2, bottom: 0.25 } },
      layout: { ...theme.layout, fontSize, fontFamily: '"IBM Plex Sans", sans-serif' },
      timeScale,
      crosshair: { mode: 0 },
    });
    axis.plot = chart.timeScale();
    const series = chart.addCandlestickSeries(candleColors(colors));
    chartRef.current = chart;
    seriesRef.current = series;

    // The measure spans the card and is one rem tall. Either dimension
    // can change without a window resize. Keep the series and zoom intact.
    const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => {
      const next = axisSize();
      if (next === fontSize) return;
      fontSize = next;
      chart.applyOptions({ layout: { fontSize } });
    });
    if (textMeasure.current) sizes?.observe(textMeasure.current);

    // Theme and red-up are attributes on <html>. Re-read the variables when
    // either changes, so all four combinations (learnings 3.8) stay correct.
    const observer = new MutationObserver(() => {
      const next = chartColors(read);
      chart.applyOptions(chartThemeOptions(next));
      series.applyOptions(candleColors(next));
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-updown"],
    });

    return () => {
      sizes?.disconnect();
      observer.disconnect();
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, []);

  const candleRows = useMemo(() => {
    const step = resolutionMs(resolution) / 1000;
    const rows: (CandlestickData | WhitespaceData)[] = [];
    for (const [index, bar] of bars.entries()) {
      const previous = bars[index - 1];
      // A single blank separates runs even if years are missing. It has no price.
      if (previous && bar.time - previous.time > step) {
        rows.push({ time: (previous.time + step) as UTCTimestamp });
      }
      const { open, high, low, close } = bar;
      rows.push({ time: bar.time as UTCTimestamp, open, high, low, close });
    }
    return rows;
  }, [bars, resolution]);
  const firstPrice = bars.length ? new Date(bars[0].time * 1000).toISOString() : null;

  // Data and precision.
  useEffect(() => {
    const series = seriesRef.current;
    if (!series) return;
    const precision = pricePrecision(bars);
    series.applyOptions({
      priceFormat: { type: "price", precision, minMove: Math.pow(10, -precision) },
    });
    series.setData(candleRows);
  }, [bars, candleRows]);

  const hasBars = bars.length > 0;
  useEffect(() => {
    // Frame the first bars even when they arrive on a later poll. Preserve zoom after that.
    const scale = chartRef.current?.timeScale();
    if (!hasBars || !scale) return;
    // Give two adjacent candles equal room on either side. The usual two
    // trailing spaces leave the first hour against the edge on a phone.
    if (candleRows.length === 2) scale.setVisibleLogicalRange({ from: -0.5, to: 1.5 });
    else scale.fitContent();
  }, [hasBars]);

  const label = RESOLUTIONS.find((r) => r.value === resolution)?.label ?? resolution;

  return (
    <Card data-price-chart={view.state === "ready" && error ? "ready-" + error : error ?? view.state}
      className="relative min-h-[340px] overflow-hidden flex flex-col mb-[var(--chart-notice-space,0px)]">
      <div className="flex flex-wrap items-center justify-between gap-2 px-[8px] py-2 border-b border-border [overflow-wrap:anywhere]">
        <div role="group" aria-label={CHART_COPY.interval} className="flex flex-wrap gap-1">
          {RESOLUTIONS.map((r) => (
            <button
              key={r.value}
              ref={r.value === resolution ? selectedInterval : undefined}
              type="button"
              onClick={() => setResolution(r.value)}
              aria-pressed={r.value === resolution}
              className={cn(
                "min-w-[44px] min-h-[44px] px-2 py-1 rounded-md text-xs font-semibold",
                r.value === resolution ? "bg-surface-2 text-text" : "text-muted hover:text-text"
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
        {/* Quiet, because the chart is still right up to its last good bar. */}
        {view.state === "ready" && error && (
          <span id={errorId} role="status" className="text-xs text-muted">{error === "busy" ? CHART_COPY.paused : CHART_COPY.stale}</span>
        )}
      </div>

      {view.state === "ready" && firstPrice && (
        <div data-chart-coverage className="flex flex-wrap gap-x-2 px-[8px] py-1 text-xs text-muted [overflow-wrap:anywhere]">
          <span>{TRADE_VIEW.firstPrice}</span>
          <time dateTime={firstPrice}>{firstPrice.slice(0, 19).replace("T", " ")}</time>
          {candleRows.length > bars.length && <span>{TRADE_VIEW.gaps}</span>}
        </div>
      )}
      <div className="relative flex-1 min-h-[max(180px,8rem)] grid">
        <div ref={textMeasure} aria-hidden="true" className="absolute inset-x-0 h-4 invisible" />
        <div
          ref={containerRef}
          role="img"
          aria-describedby={view.state === "ready" && error ? errorId : undefined}
          aria-label={TRADE_VIEW.chart(marketName ?? TRADE_VIEW.thisMarket, label)}
          className={cn("absolute inset-0", view.state !== "ready" && "invisible")}
        />
        {view.state !== "ready" && (
          <div className={cn("grid place-items-center py-4 text-center", error === "failed" ? "px-[8px]" : "px-4")}>
            {view.state === "loading" ? (
              <div role="status" className="flex items-center gap-2 text-sm text-muted">
                <div aria-hidden="true"><Spinner className="w-4 h-4" /></div>
                {CHART_COPY.loading}
              </div>
            ) : view.state === "failed" && error === "busy" ? (
              <p key="busy" role="alert" className="text-sm text-muted">{CHART_COPY.busy}</p>
            ) : view.state === "failed" ? (
              <div key="retry" data-chart-retry ref={trackRetry} className="flex flex-col items-center gap-2">
                <p id={errorId} role="alert" className="text-sm text-muted">{CHART_COPY.failed}</p>
                <Button aria-describedby={errorId} className="trade-focus min-h-[44px] min-w-[44px] max-w-full" variant="secondary" size="sm" onClick={() => {
                  selectedInterval.current?.focus();
                  setReloadKey((k) => k + 1);
                }}>
                  {CHART_COPY.retry}
                </Button>
              </div>
            ) : (
              <p role="status" className="text-sm text-muted max-w-xs">
                {view.state === "empty"
                  ? (resolution === "1D" ? CHART_COPY.emptyDaily : CHART_COPY.empty)
                  : view.state === "unsupported"
                    ? CHART_COPY.unsupported
                    : CHART_COPY.unconfigured}
              </p>
            )}
          </div>
        )}
      </div>
      {view.state === "ready" && marketName && pair && (
        <CandleCloses bars={bars} market={marketName} interval={label} quote={pair.quote}
          warning={error ? errorId : undefined} />
      )}
    </Card>
  );
}
