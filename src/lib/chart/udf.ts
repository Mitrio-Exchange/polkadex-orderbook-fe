/**
 * The price chart's decisions: what to ask the datafeed for, how to read what
 * comes back, and what to draw when there is nothing to draw.
 *
 * THE FEED. `datafeed.polkadex.ee` speaks UDF (TradingView's Universal Data
 * Feed format - a format, which needs no licence, as opposed to TradingView's
 * charting library, which does). A reply is parallel arrays, not bars:
 *
 *   { s: "ok", t: [sec, ...], o: [...], h: [...], l: [...], c: [...], v: [...] }
 *
 * WHAT THIS MODULE DOES THAT OFE'S ADAPTER DOES NOT, and each is a way a price
 * chart lies:
 *
 * 1. A MISSING VALUE IS NOT ZERO. OFE maps an absent open/high/low/close to
 *    `Number(x ?? 0)`, which draws a candle whose wick drops to zero. On a price
 *    chart that is a crash that never happened, rendered as fact. Learnings
 *    1.5. A bar with any unusable price is dropped instead.
 * 2. ORDER IS ENFORCED, NOT ASSUMED. lightweight-charts throws on data that is
 *    not strictly ascending by time. The gateway usually sends ordered bars;
 *    "usually" is the failure mode. Bars are sorted and a repeated timestamp
 *    keeps the LAST value, since a later row for the same bucket is the update.
 * 3. PRECISION COMES FROM THE PRICES. The library defaults to two decimals, so
 *    a pair trading at 0.00012 draws as a flat line at 0.00 - a chart that is
 *    wrong without looking wrong. Engineering rule 2 again, in a new place.
 *
 * Kept from OFE, because they were each learned the hard way:
 *
 * - `s: "no_data"` is SUCCESS. It is the normal answer for a pair with no
 *   trades in the window. Treating it as an error painted a red banner over a
 *   healthy testnet market.
 * - `t` is in SECONDS.
 * - The market goes over the wire as the engine's TICKER pair (`Market.name`,
 *   "PDEX/USDT"), never `Market.id` ("8-6"), which the gateway answers with a
 *   404. And never the DISPLAY pair either: the native token shows as AKSUM
 *   and the gateway only knows PDEX (learnings 1.9).
 * - Only four resolutions exist gateway-side. The others are not offered,
 *   rather than silently served as their nearest neighbour.
 *
 * Import-free.
 */

/* ------------------------------------------------------------------ */
/* Resolutions                                                         */
/* ------------------------------------------------------------------ */

export type Resolution = "1" | "5" | "60" | "1D";

/**
 * Exactly what the gateway serves, from its own rejection message:
 * "Must be one of: 1, 5, 60, 1D, 1d, D, d" - four intervals, three spellings
 * of daily. 15m, 30m, 4h and 1W are not offered, because the alternative is
 * serving 5m candles to someone who asked for 15m, which is silently wrong
 * rather than visibly limited.
 */
export const RESOLUTIONS: readonly { value: Resolution; label: string }[] = [
  { value: "1", label: "1m" },
  { value: "5", label: "5m" },
  { value: "60", label: "1h" },
  { value: "1D", label: "1D" },
] as const;

/**
 * One hour by default. Also the cheapest useful interval to poll: see
 * `pollIntervalMs` and the request cap it exists for.
 */
export const DEFAULT_RESOLUTION: Resolution = "60";

export const isResolution = (v: unknown): v is Resolution =>
  RESOLUTIONS.some((r) => r.value === v);

const MINUTE = 60_000;

export const resolutionMs = (r: Resolution): number =>
  r === "1D" ? 24 * 60 * MINUTE : Number(r) * MINUTE;

/** How many bars the first request covers. Enough to fill a wide chart. */
export const INITIAL_BARS = 300;

/* ------------------------------------------------------------------ */
/* Polling                                                             */
/* ------------------------------------------------------------------ */

/**
 * THE FEED HAS A 100,000 REQUESTS A MONTH CAP, and that is for everyone, not
 * per user. One tab polling every 15 seconds for a month is 172,800 requests
 * on its own. So:
 *
 * - a quarter of the bar length, never faster than 15s, never slower than 60s
 *   (OFE's numbers, which already fixed a flat-15s-for-everything version)
 * - nothing at all while the tab is hidden (the caller's job, see Chart)
 *
 * The honest statement is that even this does not fit the cap once real users
 * arrive. That needs streaming or a cache in front of the gateway, and it is
 * recorded as such rather than tuned away here.
 */
export const POLL_MIN_MS = 15_000;
export const POLL_MAX_MS = 60_000;

export const pollIntervalMs = (r: Resolution): number =>
  Math.min(Math.max(resolutionMs(r) / 4, POLL_MIN_MS), POLL_MAX_MS);

/** Ceiling for rate-limit backoff. Past five minutes a chart is not "live". */
export const BACKOFF_MAX_MS = 5 * MINUTE;

/**
 * Delay before the next poll, given how the last one went.
 *
 * Only a 429 backs off. A timeout or a 500 retries at the normal cadence,
 * because backing off from a transient fault just makes the chart stale for
 * longer. A 429 is the gateway saying the cap is being hit, and hammering it
 * at the same rate is how everyone's chart goes dark.
 */
export const nextPollDelay = (args: {
  resolution: Resolution;
  previousBackoffMs: number;
  status: number | null;
}): { delayMs: number; backoffMs: number } => {
  const base = pollIntervalMs(args.resolution);
  if (args.status !== 429) return { delayMs: base, backoffMs: 0 };
  const backoffMs = Math.min(
    args.previousBackoffMs > 0 ? args.previousBackoffMs * 2 : base,
    BACKOFF_MAX_MS
  );
  return { delayMs: base + backoffMs, backoffMs };
};

/* ------------------------------------------------------------------ */
/* The request                                                         */
/* ------------------------------------------------------------------ */

/**
 * The engine's ticker pair split into the gateway's `symbol` and
 * `vs_currency`, or null.
 *
 * NULL FOR ASSET IDS. "8-6" is `Market.id`; the gateway answers it with 404
 * "asset not found", and the mistake only shows up remotely on markets whose
 * ids happen to differ. Tickers are never all digits and ids always are, so
 * it is refused here, where the reason can be stated.
 */
export const splitTickerPair = (
  name: string | null | undefined
): { symbol: string; quote: string } | null => {
  const [symbol = "", quote = "", extra] = (name ?? "").trim().split(/[/-]/);
  if (!symbol || !quote || extra !== undefined) return null;
  if (/^\d+$/.test(symbol) || /^\d+$/.test(quote)) return null;
  return { symbol, quote };
};

/**
 * The history URL, or null when the market cannot be expressed.
 *
 * `base` is either the gateway origin or a same-origin path that a reverse
 * proxy forwards to it - see lib/chart/datafeed.ts for why the second is the
 * default.
 */
export const historyUrl = (args: {
  base: string;
  marketName: string | null | undefined;
  resolution: Resolution;
  fromMs: number;
  toMs: number;
}): string | null => {
  const pair = splitTickerPair(args.marketName);
  if (!pair || !args.base) return null;
  const s = (ms: number) => Math.floor(ms / 1000);
  return (
    `${args.base.replace(/\/+$/, "")}/gateway/history` +
    `?symbol=${encodeURIComponent(pair.symbol)}` +
    `&vs_currency=${encodeURIComponent(pair.quote)}` +
    `&resolution=${encodeURIComponent(args.resolution)}` +
    `&from=${s(args.fromMs)}&to=${s(args.toMs)}`
  );
};

/**
 * Request windows are quantised, so that every visitor asks the SAME URL.
 *
 * WHY. The feed's 100,000-a-month cap is shared by everyone, and a same-origin
 * proxy can cache for a few seconds (deploy/nginx.conf.example does). A cache
 * only helps if requests repeat - and with `to = Date.now()` in seconds, no two
 * requests ever do. Flooring both ends to 15-second steps makes every client
 * watching the same market and interval send an identical request within a
 * step, so N viewers cost roughly one upstream call per step instead of N.
 *
 * Floored, not rounded up, so `to` is never in the future. The forming bar is
 * at most one step behind, which is inside the poll interval anyway.
 */
export const WINDOW_STEP_MS = 15_000;

const quantise = (ms: number) => Math.floor(ms / WINDOW_STEP_MS) * WINDOW_STEP_MS;

/** The window for the first load. */
export const initialWindow = (r: Resolution, nowMs: number) => {
  const toMs = quantise(nowMs);
  return { fromMs: toMs - resolutionMs(r) * INITIAL_BARS, toMs };
};

/**
 * The window for a poll: two bars back, which is enough to catch a bucket
 * rollover between polls without re-downloading the whole history.
 */
export const pollWindow = (r: Resolution, nowMs: number) => {
  const toMs = quantise(nowMs);
  return { fromMs: toMs - resolutionMs(r) * 2, toMs };
};

/* ------------------------------------------------------------------ */
/* The reply                                                           */
/* ------------------------------------------------------------------ */

export type Bar = {
  /** Epoch SECONDS - what lightweight-charts takes, and what UDF sends. */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  /** Null when the feed did not say. Not zero - see the header. */
  volume: number | null;
};

export type UdfResult =
  | { kind: "bars"; bars: Bar[]; dropped: number }
  | { kind: "empty" }
  | { kind: "error"; message: string };

const price = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : null;
};

const amount = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : null;
};

/**
 * Read a UDF reply. Total: never throws, whatever it is handed.
 *
 * Engineering rule 4 - never trust the shape of a reply - and the reason it is
 * a result type rather than an exception: the caller has to render all three
 * outcomes, and a thrown parse error inside a polling loop is exactly the kind
 * of failure that takes a working chart down.
 *
 * `dropped` is reported rather than swallowed, so a feed sending broken rows is
 * visible in development instead of quietly thinning the chart.
 */
export const parseUdf = (reply: unknown): UdfResult => {
  if (!reply || typeof reply !== "object") {
    return { kind: "error", message: "The price feed sent something that was not a reply." };
  }
  const r = reply as Record<string, unknown>;

  // Success with nothing in it. NOT an error - see the header.
  if (r.s === "no_data") return { kind: "empty" };

  if (r.s !== "ok") {
    const stated = typeof r.errmsg === "string" && r.errmsg.trim() ? r.errmsg.trim() : null;
    return { kind: "error", message: stated ?? "The price feed reported an error." };
  }

  const t = Array.isArray(r.t) ? r.t : [];
  const col = (k: string): unknown[] => (Array.isArray(r[k]) ? (r[k] as unknown[]) : []);
  const o = col("o"), h = col("h"), l = col("l"), c = col("c"), v = col("v");

  const byTime = new Map<number, Bar>();
  let dropped = 0;

  for (let i = 0; i < t.length; i++) {
    const time = typeof t[i] === "number" ? (t[i] as number) : Number(t[i]);
    const open = price(o[i]), high = price(h[i]), low = price(l[i]), close = price(c[i]);

    if (!Number.isInteger(time) || time <= 0 || !Number.isFinite(new Date(time * 1000).getTime()) || open === null || high === null || low === null || close === null) {
      dropped++;
      continue;
    }
    // A bar whose high is below its low cannot be drawn truthfully. Dropping it
    // is better than letting the library draw an inverted candle.
    if (high < low) {
      dropped++;
      continue;
    }
    // Last write wins for a repeated bucket: a later row is the update.
    if (byTime.has(time)) dropped++;
    byTime.set(time, { time, open, high, low, close, volume: amount(v[i]) });
  }

  const bars = [...byTime.values()].sort((a, b) => a.time - b.time);
  // "ok" with no usable rows is still nothing to draw, and it is truthful to
  // say so as empty rather than as an error - unless everything was dropped,
  // which IS a problem with the feed and must not read as a quiet market.
  if (bars.length === 0) {
    return dropped > 0
      ? { kind: "error", message: "The price feed sent candles that could not be read." }
      : { kind: "empty" };
  }
  return { kind: "bars", bars, dropped };
};

/**
 * Fold a poll's bars into what is on screen.
 *
 * Replaces any bar with the same time and appends newer ones, keeping the
 * series ascending. Never lets a poll ERASE history: a poll only covers the
 * last two buckets, so an empty poll means "nothing new", not "no data".
 */
export const mergeBars = (current: Bar[], incoming: Bar[]): Bar[] => {
  if (incoming.length === 0) return current;
  const byTime = new Map(current.map((b) => [b.time, b]));
  for (const b of incoming) byTime.set(b.time, b);
  return [...byTime.values()].sort((a, b) => a.time - b.time);
};

/* ------------------------------------------------------------------ */
/* Axis precision                                                      */
/* ------------------------------------------------------------------ */

/**
 * Decimal places for the price axis, from the prices themselves.
 *
 * The library defaults to 2, which renders a pair at 0.00012 as a flat line at
 * 0.00. Four significant digits of the smallest price in view: 0.00012 gets
 * 7 decimals, 0.05 gets 5, 12 gets 2. Capped at 10, and floored at 2 so 1,234
 * does not grow pointless trailing zeros.
 *
 * (My first version counted "four past the first non-zero digit" only below 1,
 * and gave every price above 1 four decimals - the opposite of what this
 * comment claimed. The test caught it.)
 */
export const pricePrecision = (bars: Bar[]): number => {
  let min = Infinity;
  for (const b of bars) if (b.low < min) min = b.low;
  if (!Number.isFinite(min) || min <= 0) return 2;
  return Math.min(10, Math.max(2, 3 - Math.floor(Math.log10(min))));
};

/* ------------------------------------------------------------------ */
/* What the chart says                                                 */
/* ------------------------------------------------------------------ */

export type ChartView =
  | { state: "unconfigured" }
  | { state: "unsupported" }
  | { state: "loading" }
  | { state: "failed"; message: string }
  | { state: "empty" }
  | { state: "ready" };

/**
 * The one state the chart is in.
 *
 * FAILURE IS CHECKED BEFORE EMPTINESS - engineering rule 3. A failed first
 * load and a quiet market are the same empty array, and "No trades yet" over a
 * chart that could not load is a claim about the market that nobody made.
 *
 * And once there ARE bars on screen, a failed poll does not replace them. The
 * chart stays, and the failure is the caller's to mention quietly; wiping good
 * history because the latest refresh timed out is the worse outcome.
 */
export const chartView = (s: {
  configured: boolean;
  marketName: string | null | undefined;
  loading: boolean;
  error: string | null;
  bars: Bar[];
  loadedOnce: boolean;
}): ChartView => {
  if (!s.configured) return { state: "unconfigured" };
  if (!splitTickerPair(s.marketName)) return { state: "unsupported" };
  if (s.bars.length > 0) return { state: "ready" };
  if (s.error) return { state: "failed", message: s.error };
  if (s.loading || !s.loadedOnce) return { state: "loading" };
  return { state: "empty" };
};

/**
 * Copy for every non-ready state. One home, per engineering rule 14; tests
 * import these rather than restating them.
 *
 * None of them names a library, an env key or a protocol. The old placeholder
 * told users to "Connect the TradingView datafeed (or lightweight-charts)" -
 * an instruction to a developer, printed on a trader's screen (learnings 1.1).
 */
export const CHART_COPY = {
  unconfigured: "Price history is not available on this deployment.",
  unsupported: "Price history is not available for this market.",
  loading: "Loading price history...",
  empty: "No trades in this period yet. Try a longer interval.",
  failed: "Price history could not be loaded right now.",
  retry: "Try again",
  stale: "Live updates paused. Retrying.",
} as const;
