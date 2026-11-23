import BigNumber from "bignumber.js";

import { UNKNOWN_FIGURE, tickerChange } from "@/lib/trading/tickerDisplay";

export const trunc = (addr?: string, head = 6, tail = 4): string =>
  !addr ? "" : addr.length <= head + tail ? addr : `${addr.slice(0, head)}…${addr.slice(-tail)}`;

/*
  NEVER RENDER AN UNKNOWN AS A VALUE (review 2026-11-18, 3.4 U1).

  These turned undefined, null, NaN and unparseable text into "0", "$0.00" and
  "0.00%", and they sit behind every History row, the Pro book and recent
  trades, open orders and the claim panel. A missing figure is now the app's
  one unknown figure (UNKNOWN_FIGURE, the same hyphen the tickers use), and a
  real zero still reads as zero.

  A string counts only if it is a plain decimal. `parseFloat` reads a prefix,
  so "0x1A" was 0, "12abc" was 12 and "1,234.5" was 1: a wrong figure, which is
  worse than a missing one. A number counts if it is finite.
*/
const DECIMAL = /^-?\d+(\.\d+)?$/;

export const figure = (v: number | string | null | undefined): number | null => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const t = v.trim();
  return DECIMAL.test(t) ? Number(t) : null;
};

export const num = (v: number | string | null | undefined, dp = 4): string => {
  const n = figure(v);
  return n === null ? UNKNOWN_FIGURE : n.toLocaleString("en-US", { maximumFractionDigits: dp });
};

/*
  A figure to exactly the places of its step (a market's tick for a price, its lot for a size), so
  a column lines up and no step is cut. Known or not is figure()'s rule, as in num; a known figure
  is formatted from its decimal text through bignumber.js, never rounded through a float.
*/
const GROUPED = { groupSize: 3, groupSeparator: ",", decimalSeparator: "." };

export const stepped = (v: number | string | null | undefined, places: number | undefined): string => {
  const n = figure(v);
  if (n === null) return UNKNOWN_FIGURE;
  if (places === undefined || !Number.isInteger(places) || places < 0 || places > 20) return num(n);
  return new BigNumber(typeof v === "string" ? v.trim() : n).toFormat(places, BigNumber.ROUND_HALF_UP, GROUPED);
};

export const usd = (v: number | string | null | undefined): string => {
  const n = figure(v);
  return n === null ? UNKNOWN_FIGURE : n.toLocaleString("en-US", { style: "currency", currency: "USD" });
};

/** The same text as the ticker's 24h change (`tickerChange`), so a 0 move reads "0.00%" in both. */
export const pct = (v: number | string | null | undefined): string => {
  const n = figure(v);
  return n === null ? UNKNOWN_FIGURE : tickerChange(n).text;
};

export const copy = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};
