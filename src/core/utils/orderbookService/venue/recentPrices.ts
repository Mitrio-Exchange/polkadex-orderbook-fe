import type { VenueRest } from "@/venue/rest";
import { VenueError } from "@/venue/errors";
import type { Terms } from "./mapping";
import { pow10, ratioText } from "./units";
import { RECENT_PRICES_LIMIT, type RecentPrices } from "@/lib/chart/recentPrices";

export const RECENT_PRICES_TIMEOUT_MS = 10_000;
const unreadable = () => new VenueError({ kind: "malformed", message: "The recent price reply could not be read." });

export async function readRecentPrices(rest: VenueRest, terms: Terms, signal?: AbortSignal): Promise<RecentPrices> {
  signal?.throwIfAborted();
  const stop = new AbortController();
  const abort = () => stop.abort(signal?.reason);
  const checkedAt = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    signal?.addEventListener("abort", abort, { once: true });
    const cancelled = new Promise<never>((_, reject) => {
      stop.signal.addEventListener("abort", () => reject(stop.signal.reason), { once: true });
      timer = setTimeout(() => stop.abort(new VenueError({ kind: "network", message: "The price read took too long." })), RECENT_PRICES_TIMEOUT_MS);
    });
    const reply = await Promise.race([rest.trades(terms.venueId, RECENT_PRICES_LIMIT, stop.signal), cancelled]);
    stop.signal.throwIfAborted();
    if (reply.market !== terms.venueId || reply.trades.length > RECENT_PRICES_LIMIT || terms.lot <= 0n ||
      [terms.baseDecimals, terms.quoteDecimals].some((n) => !Number.isSafeInteger(n) || n < 0 || n > 38)) throw unreadable();
    let lastSeq = 0;
    const points = reply.trades.map((trade) => {
      if (trade.market !== terms.venueId || trade.seq > reply.seq || trade.seq < lastSeq ||
        trade.price === "0" || !Number.isFinite(new Date(trade.ts_ms).getTime())) throw unreadable();
      lastSeq = trade.seq;
      // u128 lot and up to 38 quote decimals need more than the legacy
      // priceText's 18 places. Keep tiny values nonzero; UI labels state rounding.
      const price = ratioText(BigInt(trade.price) * pow10(terms.baseDecimals), terms.lot * pow10(terms.quoteDecimals), 80);
      return { at: trade.ts_ms, units: trade.price, price };
    });
    return { seq: reply.seq, checkedAt, points };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}
