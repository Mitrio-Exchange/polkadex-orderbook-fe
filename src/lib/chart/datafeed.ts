import { DATAFEED_PATH } from "@/config/datafeedProxy";

import { historyUrl, parseUdf, type Resolution, type UdfResult } from "./udf";

/**
 * The chart's one network call.
 *
 * ALWAYS SAME-ORIGIN, AND NEVER CARRIES A SECRET. The gateway wants an
 * `X-Gateway-Secret` header; the browser does not have it and never will. It
 * asks `/datafeed/...` on its own origin and a server adds the header - vite's
 * proxy in development, nginx in production. The reasoning, and the proxy
 * itself, are in src/config/datafeedProxy.ts.
 *
 * `SERVER_BASE_URL` reaches the bundle only to answer "is there a chart on this
 * deployment at all". The browser never requests it.
 */

const CONFIGURED = (import.meta.env.VITE_SERVER_BASE_URL ?? "").trim() !== "";

export const chartConfigured = (): boolean => CONFIGURED;

/**
 * Longer than this and the reply is already superseded by the next poll.
 * The gateway has been seen taking 45s on a cold upstream.
 */
export const REQUEST_TIMEOUT_MS = 20_000;

export type FetchResult = (UdfResult | { kind: "unlisted" }) & { status: number | null };

/** The feed's own 404: it answered, and it has no such market. A web server's 404 page is not this. */
const isUnlisted = (status: number, body: string): boolean => {
  if (status !== 404) return false;
  try { return /^symbol not found/i.test(String((JSON.parse(body) as { errmsg?: unknown } | null)?.errmsg)); }
  catch { return false; }
};

/**
 * Fetch one window of history. Never throws: every outcome is a value, because
 * this runs inside a polling loop and a throw there is how a working chart
 * stops updating for good.
 *
 * The `message` on an error is for the console, not the screen - it carries
 * the URL and the status, which are what distinguish an unknown symbol from an
 * unsupported resolution from a proxy that is not set up. The screen says
 * something a trader can use; see CHART_COPY.
 */
export const fetchHistory = async (args: {
  marketName: string;
  resolution: Resolution;
  fromMs: number;
  toMs: number;
  signal?: AbortSignal;
}): Promise<FetchResult> => {
  const url = historyUrl({ base: DATAFEED_PATH, ...args });
  if (!url) {
    return { kind: "error", status: null, message: `[chart] no request possible for market "${args.marketName}"` };
  }

  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), REQUEST_TIMEOUT_MS);
  // Either the caller (market or interval changed) or the timeout can cancel.
  const onCallerAbort = () => timeout.abort();
  args.signal?.addEventListener("abort", onCallerAbort);

  try {
    // No headers at all: a same-origin GET with none is a simple request, so
    // there is no CORS preflight doubling each poll.
    const response = await fetch(url, { signal: timeout.signal });
    if (!response.ok) {
      const body = await response.text().catch(() => "");
      if (isUnlisted(response.status, body)) return { kind: "unlisted", status: response.status };
      return {
        kind: "error",
        status: response.status,
        message: `[chart] HTTP ${response.status} GET ${url} ${body.slice(0, 200)}`,
      };
    }
    let json: unknown;
    try {
      json = await response.json();
    } catch {
      // A 200 that is not JSON is the SPA fallback serving index.html for
      // /datafeed/..., which is what a host with no proxy route does.
      return {
        kind: "error",
        status: response.status,
        message: `[chart] reply was not JSON - is the ${DATAFEED_PATH} proxy configured on this host? GET ${url}`,
      };
    }
    return { ...parseUdf(json), status: response.status };
  } catch (e) {
    const aborted = (e as { name?: string } | null)?.name === "AbortError";
    return {
      kind: "error",
      status: null,
      message: aborted
        ? `[chart] aborted or timed out after ${REQUEST_TIMEOUT_MS / 1000}s GET ${url}`
        : `[chart] network error GET ${url}: ${String((e as Error)?.message ?? e)}`,
    };
  } finally {
    clearTimeout(timer);
    args.signal?.removeEventListener("abort", onCallerAbort);
  }
};
