import { TRADE_VIEW } from "@/copy/tradeView";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  createChart,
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
import { chartColors, chartThemeOptions, candleColors } from "@/lib/chart/theme";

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
  const [loading, setLoading] = useState(false);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** A poll failed while a chart was already on screen. Quiet, not a takeover. */
  const [stale, setStale] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const view = chartView({ configured, marketName, loading, error, bars, loadedOnce });

  /* ---------------- data: first load, then poll ---------------- */

  useEffect(() => {
    if (!configured || !marketName || view.state === "unsupported") return;

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | null = null;
    let inFlight = false;
    let backoffMs = 0;
    let stopped = false;

    setBars([]);
    setError(null);
    setStale(false);
    setLoadedOnce(false);
    setLoading(true);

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
    const tick = async () => {
      timer = null;
      if (stopped) return;
      if (document.visibilityState !== "visible" || inFlight) {
        schedule(nextPollDelay({ resolution, previousBackoffMs: backoffMs, status: null }).delayMs);
        return;
      }
      inFlight = true;
      const result = await fetchHistory({
        marketName, resolution, ...pollWindow(resolution, Date.now()), signal: controller.signal,
      });
      inFlight = false;
      if (stopped) return;

      if (result.kind === "bars") {
        setBars((current) => mergeBars(current, result.bars));
        setStale(false);
      } else if (result.kind === "error") {
        // Keep the chart. A refresh that failed is not a reason to wipe history.
        console.warn(result.message);
        setStale(true);
      }
      const next = nextPollDelay({ resolution, previousBackoffMs: backoffMs, status: result.status });
      backoffMs = next.backoffMs;
      schedule(next.delayMs);
    };

    // Coming back to the tab should not wait out a stale timer.
    const onVisible = () => {
      if (document.visibilityState === "visible" && timer && !inFlight) {
        clearTimeout(timer);
        schedule(0);
      }
    };
    document.addEventListener("visibilitychange", onVisible);

    (async () => {
      const result = await fetchHistory({
        marketName, resolution, ...initialWindow(resolution, Date.now()), signal: controller.signal,
      });
      if (stopped) return;
      setLoading(false);
      setLoadedOnce(true);
      if (result.kind === "bars") setBars(result.bars);
      if (result.kind === "error") {
        console.warn(result.message);
        setError(result.message);
      }
      // Poll even after an empty or failed first load: a market with no trades
      // yet will get one, and a transient failure should heal on its own.
      schedule(nextPollDelay({ resolution, previousBackoffMs: 0, status: result.status }).delayMs);
    })();

    return () => {
      stopped = true;
      controller.abort();
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // view.state is derived from the other inputs; listing it would restart the
    // subscription on its own output. The inputs below are the subscription.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configured, marketName, resolution, reloadKey]);

  /* ---------------- the library ---------------- */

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

    const chart = createChart(el, {
      autoSize: true,
      ...chartThemeOptions(colors),
      timeScale: { ...chartThemeOptions(colors).timeScale, timeVisible: true, secondsVisible: false },
      crosshair: { mode: 0 },
    });
    const series = chart.addCandlestickSeries(candleColors(colors));
    chartRef.current = chart;
    seriesRef.current = series;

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

  // A new market or interval should frame its own data, not the previous zoom.
  useEffect(() => {
    if (bars.length > 0) chartRef.current?.timeScale().fitContent();
    // Only on the first bars for a given market/interval, not on every poll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedOnce, marketName, resolution]);

  const label = RESOLUTIONS.find((r) => r.value === resolution)?.label ?? resolution;

  return (
    <Card className="relative h-[340px] overflow-hidden flex flex-col">
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-border">
        <div role="group" aria-label="Candle interval" className="flex gap-1">
          {RESOLUTIONS.map((r) => (
            <button
              key={r.value}
              type="button"
              onClick={() => setResolution(r.value)}
              aria-pressed={r.value === resolution}
              className={cn(
                "px-2 py-1 rounded-md text-xs font-semibold",
                r.value === resolution ? "bg-surface-2 text-text" : "text-muted hover:text-text"
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
        {/* Quiet, because the chart is still right up to its last good bar. */}
        {view.state === "ready" && stale && (
          <span className="text-[11px] text-muted">{CHART_COPY.stale}</span>
        )}
      </div>

      {view.state === "ready" && firstPrice && (
        <div className="flex flex-wrap gap-x-2 px-3 py-1 text-xs text-muted">
          <span>{TRADE_VIEW.firstPrice}</span>
          <time dateTime={firstPrice}>{firstPrice.slice(0, 19).replace("T", " ")}</time>
          {candleRows.length > bars.length && <span>{TRADE_VIEW.gaps}</span>}
        </div>
      )}
      <div className="relative flex-1 min-h-0">
        <div
          ref={containerRef}
          role="img"
          aria-label={TRADE_VIEW.chart(marketName ?? TRADE_VIEW.thisMarket, label)}
          className={cn("absolute inset-0", view.state !== "ready" && "invisible")}
        />
        {view.state !== "ready" && (
          <div className="absolute inset-0 grid place-items-center px-6 text-center">
            {view.state === "loading" ? (
              <div className="flex items-center gap-2 text-sm text-muted">
                <Spinner className="w-4 h-4" />
                {CHART_COPY.loading}
              </div>
            ) : view.state === "failed" ? (
              <div className="flex flex-col items-center gap-3">
                <p role="alert" className="text-sm text-muted">{CHART_COPY.failed}</p>
                <Button variant="secondary" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
                  {CHART_COPY.retry}
                </Button>
              </div>
            ) : (
              <p className="text-sm text-muted max-w-xs">
                {view.state === "empty"
                  ? CHART_COPY.empty
                  : view.state === "unsupported"
                    ? CHART_COPY.unsupported
                    : CHART_COPY.unconfigured}
              </p>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
