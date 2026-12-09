import { sameAccount } from "@/venue/codec";
import { VenueError } from "@/venue/errors";
import { parseAccountOrders, type RestingOrder, type HistoryOrder } from "@/venue/wire";
import { WAITING_TRADES_PAGE_LIMIT, WAITING_TRADES_ROW_LIMIT, WaitingTradesError, type WaitingTrades } from "@/lib/trade/waitingTrades";
import type { Terms } from "./mapping";
import { lotsText, unitsText, ratioText, pow10 } from "./units";

export const WAITING_TRADES_TIMEOUT_MS = 10_000;

function fillProgress(order: RestingOrder, entry: HistoryOrder | null | undefined, terms: Terms) {
  if (!entry || entry.market !== order.market || entry.side !== order.side || entry.price !== order.price ||
      entry.client_id !== order.client_id || entry.outcome !== "resting") return null;
  const original = BigInt(entry.qty);
  const filled = original - BigInt(order.remaining_lots) * terms.lot;
  if (original % terms.lot !== 0n || filled < BigInt(entry.filled_lots) * terms.lot) return null;
  return { original: unitsText(original, terms.baseDecimals), filled: unitsText(filled, terms.baseDecimals) };
}

export async function readWaitingTrades({ main, terms, read }: {
  main: string; terms: Terms; read: (offset: number, limit: number, signal: AbortSignal) => Promise<unknown>;
}, signal?: AbortSignal): Promise<WaitingTrades> {
  signal?.throwIfAborted();
  const stop = new AbortController(); const abort = () => stop.abort(signal?.reason);
  const checkedAt = Date.now(); let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    if (terms.lot <= 0n || [terms.baseDecimals, terms.quoteDecimals].some(n => !Number.isSafeInteger(n) || n < 0 || n > 38)) throw new WaitingTradesError("failed");
    signal?.addEventListener("abort", abort, { once: true });
    const cancelled = new Promise<never>((_, reject) => {
      stop.signal.addEventListener("abort", () => reject(stop.signal.reason), { once: true });
      timer = setTimeout(() => stop.abort(new WaitingTradesError("failed")), WAITING_TRADES_TIMEOUT_MS);
    });
    let seq: number | null = null; let total: number | null = null; let lastId = 0;
    const orders: RestingOrder[] = [];
    const history = new Map<number, HistoryOrder | null>();
    for (let count = 0; count < WAITING_TRADES_PAGE_LIMIT && orders.length < WAITING_TRADES_ROW_LIMIT; count++) {
      stop.signal.throwIfAborted();
      const requested = WAITING_TRADES_ROW_LIMIT - orders.length;
      const page = parseAccountOrders(await Promise.race([read(orders.length, requested, stop.signal), cancelled]), "waiting trades");
      stop.signal.throwIfAborted();
      if (!sameAccount(page.main, main) || page.offset !== orders.length || page.limit < 1 || page.limit > requested) throw new WaitingTradesError("failed");
      if (seq !== null && (seq !== page.seq || total !== page.total_orders)) throw new WaitingTradesError("changed");
      if (page.total_orders < page.offset || page.orders.length !== Math.min(page.limit, page.total_orders - page.offset)) throw new WaitingTradesError("failed");
      for (const order of page.orders) {
        if (order.order_id <= lastId || order.order_id > page.seq || order.remaining_lots === "0" || order.price === "0") throw new WaitingTradesError("failed");
        lastId = order.order_id;
      }
      for (const entry of page.history) {
        const prior = history.get(entry.order_id);
        if (prior === undefined) history.set(entry.order_id, entry);
        else if (prior && JSON.stringify(prior) !== JSON.stringify(entry)) history.set(entry.order_id, null);
      }
      seq = page.seq; total = page.total_orders; orders.push(...page.orders);
      if (orders.length === total) break;
    }
    return { seq: seq!, checkedAt, complete: orders.length === total, rows: orders.filter(o => o.market === terms.venueId).reverse().map(o => ({
      id: o.order_id, side: o.side,
      price: ratioText(BigInt(o.price) * pow10(terms.baseDecimals), terms.lot * pow10(terms.quoteDecimals), 80),
      progress: fillProgress(o, history.get(o.order_id), terms),
      remaining: lotsText(o.remaining_lots, terms),
      held: unitsText(o.reserved, o.side === "buy" ? terms.quoteDecimals : terms.baseDecimals),
    })) };
  } catch (error) {
    signal?.throwIfAborted();
    if (error instanceof WaitingTradesError) throw error;
    const kind = error instanceof VenueError ? error.kind : null;
    throw new WaitingTradesError(kind === "locked" ? "locked"
      : ["scope_expired", "unregistered_proxy", "not_registered", "proxy_not_registered", "wrong_account", "forbidden", "unauthorized"].includes(kind ?? "") ? "access"
      : error instanceof VenueError && error.status === 429 ? "busy" : "failed");
  } finally { clearTimeout(timer); signal?.removeEventListener("abort", abort); }
}
