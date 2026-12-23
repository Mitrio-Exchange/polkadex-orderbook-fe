import { describe, it, expect } from "vitest";

import { CHAIN } from "@/config/brand";
import { displayPair, isMappingActive } from "@/lib/chain/displaySymbol";
import {
  RESOLUTIONS,
  DEFAULT_RESOLUTION,
  isResolution,
  resolutionMs,
  pollIntervalMs,
  nextPollDelay,
  POLL_MIN_MS,
  POLL_MAX_MS,
  BACKOFF_MAX_MS,
  splitTickerPair,
  historyUrl,
  initialWindow,
  pollWindow,
  INITIAL_BARS,
  WINDOW_STEP_MS,
  parseUdf,
  mergeBars,
  pricePrecision,
  chartView,
  CHART_COPY,
  type Bar,
} from "./udf";

/*
 * Three of these groups are about the chart telling the truth, not about
 * plumbing: a missing price is not zero, the axis must show a low-priced
 * pair's movement, and a failed load must not read as a quiet market.
 */

const T = 1_758_470_400; // seconds

const bar = (time: number, close = 1, over: Partial<Bar> = {}): Bar => ({
  time, open: close, high: close, low: close, close, volume: 1, ...over,
});

describe("resolutions", () => {
  it("offers exactly the four the gateway serves", () => {
    // 15m/30m/4h/1W would always error, or worse, be served as a neighbour.
    expect(RESOLUTIONS.map((r) => r.value)).toEqual(["1", "5", "60", "1D"]);
    expect(isResolution("15")).toBe(false);
    expect(isResolution("1W")).toBe(false);
    expect(isResolution(DEFAULT_RESOLUTION)).toBe(true);
  });

  it("knows how long each bar is", () => {
    expect(resolutionMs("1")).toBe(60_000);
    expect(resolutionMs("60")).toBe(3_600_000);
    expect(resolutionMs("1D")).toBe(86_400_000);
  });
});

describe("polling", () => {
  it("never polls faster than 15s or slower than 60s", () => {
    for (const { value } of RESOLUTIONS) {
      const ms = pollIntervalMs(value);
      expect(ms).toBeGreaterThanOrEqual(POLL_MIN_MS);
      expect(ms).toBeLessThanOrEqual(POLL_MAX_MS);
    }
    expect(pollIntervalMs("1")).toBe(15_000);
    expect(pollIntervalMs("1D")).toBe(60_000);
  });

  it("defaults to an interval that polls once a minute, not four times", () => {
    /*
      The feed is capped at 100,000 requests a month for EVERYONE. A tab on a
      1-minute chart polls 4x as often as one on the default.
    */
    expect(pollIntervalMs(DEFAULT_RESOLUTION)).toBe(60_000);
  });

  it("backs off only on a 429, doubling up to a ceiling", () => {
    const first = nextPollDelay({ resolution: "60", previousBackoffMs: 0, status: 429 });
    expect(first.backoffMs).toBe(60_000);
    expect(first.delayMs).toBe(120_000);

    const second = nextPollDelay({ resolution: "60", previousBackoffMs: first.backoffMs, status: 429 });
    expect(second.backoffMs).toBe(120_000);

    let b = second.backoffMs;
    for (let i = 0; i < 10; i++) b = nextPollDelay({ resolution: "60", previousBackoffMs: b, status: 429 }).backoffMs;
    expect(b).toBe(BACKOFF_MAX_MS);
  });

  it("does NOT back off from a timeout or a 500, and resets after success", () => {
    // Backing off from a transient fault just leaves the chart stale longer.
    for (const status of [500, 504, null, 200]) {
      expect(nextPollDelay({ resolution: "60", previousBackoffMs: 240_000, status })).toEqual({
        delayMs: 60_000,
        backoffMs: 0,
      });
    }
  });
});

describe("the market goes over the wire as the ENGINE ticker pair", () => {
  it("splits a ticker pair", () => {
    expect(splitTickerPair("PDEX/USDT")).toEqual({ symbol: "PDEX", quote: "USDT" });
    expect(splitTickerPair("WETH-USDT")).toEqual({ symbol: "WETH", quote: "USDT" });
  });

  it("refuses asset ids, which the gateway answers with 404", () => {
    // Market.id is "8-6"; it is well-formed and wrong, and only fails remotely.
    expect(splitTickerPair("8-6")).toBeNull();
    expect(splitTickerPair("PDEX-6")).toBeNull();
  });

  it("refuses anything that is not exactly two parts", () => {
    for (const v of ["", "PDEX", "/USDT", "PDEX/", "A/B/C", null, undefined]) {
      expect(splitTickerPair(v)).toBeNull();
    }
  });

  it("sends the WIRE symbol, and the display pair would be wrong", () => {
    /*
      Learnings 1.9. When the native token is displayed under another name than
      its id (it was shown as AKSUM while the gateway only knew PDEX), handing
      the feed displayPair() fails for exactly the markets that matter most.
      Today the two agree on PDEX, so the hazard is dormant; the request must
      still be built from the wire id, so it stays right if they differ again.
    */
    const wire = `${CHAIN.nativeAssetId}/USDT`;
    const url = historyUrl({ base: "/datafeed", marketName: wire, resolution: "60", fromMs: 0, toMs: 1000 });
    expect(url).toContain(`symbol=${CHAIN.nativeAssetId}`);
    if (isMappingActive()) {
      expect(url).not.toContain(`symbol=${CHAIN.nativeSymbol}`);
      expect(displayPair(CHAIN.nativeAssetId, "USDT")).not.toBe(wire);
    }
  });
});

describe("historyUrl", () => {
  it("builds the gateway's request, in seconds", () => {
    const url = historyUrl({
      base: "https://feed.example/", marketName: "WETH/USDT", resolution: "5",
      fromMs: 1_000_000, toMs: 2_000_999,
    });
    expect(url).toBe(
      "https://feed.example/gateway/history?symbol=WETH&vs_currency=USDT&resolution=5&from=1000&to=2000"
    );
  });

  it("works with a same-origin proxy path", () => {
    expect(
      historyUrl({ base: "/datafeed", marketName: "WETH/USDT", resolution: "1D", fromMs: 0, toMs: 0 })
    ).toMatch(/^\/datafeed\/gateway\/history\?/);
  });

  it("returns null rather than a request that can only fail", () => {
    // "symbol=&vs_currency=" comes back as no_data: an empty chart, no reason.
    expect(historyUrl({ base: "/datafeed", marketName: "8-6", resolution: "60", fromMs: 0, toMs: 0 })).toBeNull();
    expect(historyUrl({ base: "", marketName: "WETH/USDT", resolution: "60", fromMs: 0, toMs: 0 })).toBeNull();
  });

  it("asks for a full chart first and two bars on each poll", () => {
    const now = 9_990_000_000; // an exact multiple of the 15s step
    expect(now - initialWindow("60", now).fromMs).toBe(3_600_000 * INITIAL_BARS);
    expect(now - pollWindow("60", now).fromMs).toBe(3_600_000 * 2);
  });

  it("gives every visitor in the same 15s step the SAME request", () => {
    /*
      The feed's cap is shared by everyone, and a proxy cache only helps if
      requests repeat. With `to = Date.now()` no two ever did.
    */
    const a = 9_990_000_000 + 1_000;
    const b = 9_990_000_000 + 14_999;
    const url = (now: number) =>
      historyUrl({ base: "/datafeed", marketName: "WETH/USDT", resolution: "60", ...pollWindow("60", now) });
    expect(url(a)).toBe(url(b));
    expect(url(a)).not.toBe(url(9_990_000_000 + WINDOW_STEP_MS));
  });

  it("never asks for a window that ends in the future", () => {
    const now = 9_990_000_000 + 14_999;
    expect(pollWindow("60", now).toMs).toBeLessThanOrEqual(now);
    expect(initialWindow("60", now).toMs).toBeLessThanOrEqual(now);
    expect(now - pollWindow("60", now).toMs).toBeLessThan(WINDOW_STEP_MS);
  });
});

describe("parseUdf", () => {
  it("reads parallel arrays into bars, keeping seconds", () => {
    const out = parseUdf({ s: "ok", t: [T], o: [1], h: [2], l: [0.5], c: [1.5], v: [10] });
    expect(out).toEqual({
      kind: "bars", dropped: 0,
      bars: [{ time: T, open: 1, high: 2, low: 0.5, close: 1.5, volume: 10 }],
    });
  });

  it("accepts numeric strings", () => {
    const out = parseUdf({ s: "ok", t: [T], o: ["1"], h: ["2"], l: ["0.5"], c: ["1.5"], v: ["10"] });
    expect(out.kind === "bars" && out.bars[0].close).toBe(1.5);
  });

  it("treats no_data as SUCCESS, not an error", () => {
    // Treating it as an error painted a red banner over a healthy market.
    expect(parseUdf({ s: "no_data" })).toEqual({ kind: "empty" });
  });

  it("DROPS a bar with a missing price instead of drawing it at zero", () => {
    /*
      THE LIE THIS PREVENTS. OFE's adapter does Number(x ?? 0), so an absent
      low draws a wick to zero - a crash that never happened, shown as fact.
    */
    const out = parseUdf({
      s: "ok", t: [T, T + 60], o: [1, 1], h: [2, 2], l: [undefined, 0.5], c: [1, 1],
    });
    expect(out.kind).toBe("bars");
    if (out.kind !== "bars") return;
    expect(out.bars.map((b) => b.time)).toEqual([T + 60]);
    expect(out.dropped).toBe(1);
    expect(Math.min(...out.bars.map((b) => b.low))).toBeGreaterThan(0);
  });

  it("drops zero, negative and non-numeric prices for the same reason", () => {
    for (const bad of [0, -1, "abc", NaN, Infinity, null]) {
      const out = parseUdf({ s: "ok", t: [T], o: [bad], h: [2], l: [1], c: [1] });
      expect(out.kind).toBe("error");
    }
  });

  it("drops an inverted candle", () => {
    const out = parseUdf({ s: "ok", t: [T, T + 60], o: [1, 1], h: [0.5, 2], l: [2, 1], c: [1, 1] });
    expect(out.kind === "bars" && out.bars.map((b) => b.time)).toEqual([T + 60]);
  });

  it("keeps volume unknown rather than zero when the feed omits it", () => {
    const out = parseUdf({ s: "ok", t: [T], o: [1], h: [1], l: [1], c: [1] });
    expect(out.kind === "bars" && out.bars[0].volume).toBeNull();
  });

  it("SORTS, because the chart library throws on unordered data", () => {
    const out = parseUdf({ s: "ok", t: [T + 120, T, T + 60], o: [3, 1, 2], h: [3, 1, 2], l: [3, 1, 2], c: [3, 1, 2] });
    expect(out.kind === "bars" && out.bars.map((b) => b.time)).toEqual([T, T + 60, T + 120]);
  });

  it("keeps the LAST row for a repeated bucket", () => {
    // A later row for the same bucket is the update; the library throws on a
    // duplicate time, so one of them has to go.
    const out = parseUdf({ s: "ok", t: [T, T], o: [1, 1], h: [1, 5], l: [1, 1], c: [1, 5] });
    expect(out.kind === "bars" && out.bars).toHaveLength(1);
    expect(out.kind === "bars" && out.bars[0].close).toBe(5);
  });

  it("reports an error, not a quiet market, when EVERY row is unusable", () => {
    // "No trades yet" over a feed sending garbage would be a false claim.
    const out = parseUdf({ s: "ok", t: [T, T + 60], o: [null, null], h: [1, 1], l: [1, 1], c: [1, 1] });
    expect(out.kind).toBe("error");
  });

  it("is total: never throws, whatever it is handed", () => {
    for (const v of [null, undefined, 42, "ok", [], {}, { s: "ok" }, { s: "ok", t: "nope" }, { s: "weird" }]) {
      expect(() => parseUdf(v)).not.toThrow();
    }
    expect(parseUdf({ s: "ok" })).toEqual({ kind: "empty" });
  });

  it("carries the gateway's own error text", () => {
    expect(parseUdf({ s: "error", errmsg: "Invalid resolution" })).toEqual({
      kind: "error", message: "Invalid resolution",
    });
    const fallback = parseUdf({ s: "error" });
    expect(fallback.kind === "error" && fallback.message.length).toBeGreaterThan(0);
  });
});

describe("mergeBars", () => {
  it("updates the current bar and appends the new one, in order", () => {
    const out = mergeBars([bar(T, 1), bar(T + 60, 2)], [bar(T + 60, 3), bar(T + 120, 4)]);
    expect(out.map((b) => [b.time, b.close])).toEqual([[T, 1], [T + 60, 3], [T + 120, 4]]);
  });

  it("never lets an empty poll erase history", () => {
    // A poll covers two buckets. Empty means nothing new, not no data.
    const current = [bar(T), bar(T + 60)];
    expect(mergeBars(current, [])).toBe(current);
  });
});

describe("pricePrecision", () => {
  it("shows movement on a low-priced pair", () => {
    /*
      THE FLAT-LINE BUG. The library defaults to two decimals, so a pair at
      0.00012 draws as a straight line at 0.00 - wrong without looking wrong.
    */
    expect(pricePrecision([bar(T, 0.00012)])).toBeGreaterThanOrEqual(7);
    expect((0.00012).toFixed(pricePrecision([bar(T, 0.00012)]))).not.toMatch(/^0\.0+$/);
  });

  it("does not add pointless decimals to a large price", () => {
    expect(pricePrecision([bar(T, 1234)])).toBe(2);
  });

  it("uses the smallest price in view", () => {
    expect(pricePrecision([bar(T, 12), bar(T + 60, 0.05)])).toBe(5);
  });

  it("caps precision, and survives having no bars", () => {
    expect(pricePrecision([bar(T, 1e-15)])).toBe(10);
    expect(pricePrecision([])).toBe(2);
  });
});

describe("chartView", () => {
  const base = {
    configured: true, marketName: "WETH/USDT", loading: false,
    error: null as string | null, bars: [] as Bar[], loadedOnce: true,
  };

  it("checks FAILURE before EMPTINESS", () => {
    /*
      Engineering rule 3. A failed load and a quiet market are the same empty
      array; "No trades yet" over a chart that could not load is a false claim
      about the market.
    */
    expect(chartView({ ...base, error: "timed out" })).toEqual({ state: "failed", message: "timed out" });
    expect(chartView(base)).toEqual({ state: "empty" });
  });

  it("keeps a working chart on screen when a later poll fails", () => {
    // Wiping good history because the latest refresh timed out is worse.
    expect(chartView({ ...base, bars: [bar(T)], error: "timed out" }).state).toBe("ready");
  });

  it("is loading until the first reply, not empty", () => {
    expect(chartView({ ...base, loadedOnce: false }).state).toBe("loading");
    expect(chartView({ ...base, loading: true }).state).toBe("loading");
  });

  it("says a market has no history here when the feed does not list it, unless it has bars", () => {
    expect(chartView({ ...base, error: "unlisted" })).toEqual({ state: "unsupported" });
    expect(chartView({ ...base, error: "unlisted", bars: [bar(T)] })).toEqual({ state: "ready" });
  });

  it("says unconfigured and unsupported rather than failing forever", () => {
    expect(chartView({ ...base, configured: false }).state).toBe("unconfigured");
    expect(chartView({ ...base, marketName: "8-6" }).state).toBe("unsupported");
  });
});

describe("CHART_COPY", () => {
  it("never shows a trader developer vocabulary", () => {
    /*
      Learnings 1.1. The placeholder this replaces told users to "Connect the
      TradingView datafeed (or lightweight-charts)".
    */
    const all = Object.values(CHART_COPY).join(" ");
    for (const term of ["TradingView", "lightweight", "datafeed", "UDF", "gateway", "env", "VITE_", "404"]) {
      expect(all.toLowerCase()).not.toContain(term.toLowerCase());
    }
  });

  it("offers a way out of the empty state", () => {
    // Learnings 5.3: an empty state names the next step.
    expect(CHART_COPY.empty).toMatch(/longer interval/i);
  });
});

it("drops unrepresentable timestamps before drawing or formatting the first price", () => {
  const result = parseUdf({ s: "ok", t: [Number.MAX_SAFE_INTEGER, T], o: [1,1], h: [2,2], l: [1,1], c: [2,2] });
  expect(result).toMatchObject({ kind: "bars", dropped: 1, bars: [{ time: T }] });
});

it("keeps chart messages free of deployment jargon and offers a remedy for a failed read", () => {
  expect(CHART_COPY.unconfigured).not.toMatch(/deployment/i);
  expect(CHART_COPY.failed).toMatch(/check your connection|try again/i);
});
