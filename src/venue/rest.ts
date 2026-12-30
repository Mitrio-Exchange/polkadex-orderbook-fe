// The gateway's /v1 HTTP surface, typed (api.md §3). Reads carry the session token in the
// authorization header only (api.md §4); writes carry their own signature (api.md §5).
import { toastTitle } from "@/lib/notify/toastTitle";

import { MARKET, whole } from "./codec";
import { VenueError, refusal } from "./errors";
import type { BulkCancelBody, OrderBody, RegisterBody, SessionBody, SignedCancel, WithdrawBody } from "./signer";
import * as wire from "./wire";

type Query = Record<string, string | number | undefined>;
type Call = { token?: string; body?: unknown; query?: Query; signal?: AbortSignal; cache?: RequestCache };

export type VenueRest = ReturnType<typeof createVenueRest>;

// A 2xx whose body cannot be read; a 202 was logged all the same, so it never reads as a refusal.
const unreadable = (endpoint: string, status: number, detail: string): VenueError =>
  new VenueError({
    kind: "malformed",
    status,
    endpoint,
    message:
      status === 202
        ? `${endpoint} was logged (202), but its reply could not be read: ${detail}`
        : `${endpoint} answered ${status} with a reply this client cannot read: ${detail}`,
  });

// A browser's fetch called unbound throws "Illegal invocation", so the default keeps its receiver.
export const browserFetch: typeof fetch = (input, init) => globalThis.fetch(input, init);

export type VenueRestOptions = { baseUrl: string; fetch?: typeof fetch };

export const createVenueRest = ({ baseUrl, fetch: send = browserFetch }: VenueRestOptions) => {
  const base = baseUrl.trim().replace(/\/+$/, "");
  if (!base) {
    const message = "VENUE_GATEWAY_URL is not set, so there is no gateway to ask";
    throw new VenueError({ kind: "config", message });
  }

  const call = async <T>(
    method: string,
    path: string,
    read: wire.Read<T>,
    options: Call = {}
  ): Promise<T> => {
    options.signal?.throwIfAborted();
    const { token, body, query } = options;
    const endpoint = `${method} /v1${path}`;
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value !== undefined) search.set(key, String(value));
    }
    const suffix = search.toString();
    const headers: Record<string, string> = {};
    if (body !== undefined) headers["content-type"] = "application/json";
    if (token) headers.authorization = `Bearer ${token}`;

    let response: Response;
    let text: string;
    try {
      response = await send(`${base}/v1${path}${suffix ? `?${suffix}` : ""}`, {
        method,
        redirect: "error",
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        ...(options.signal ? { signal: options.signal } : {}),
        ...(options.cache ? { cache: options.cache } : {}),
      });
    } catch (error) {
      const message = `${endpoint} got no answer: ${toastTitle(error)}`;
      throw new VenueError({ kind: "network", endpoint, message });
    }
    try {
      text = await response.text();
    } catch (error) {
      if (response.ok) throw unreadable(endpoint, response.status, toastTitle(error));
      const message = `${endpoint} lost its answer: ${toastTitle(error)}`;
      throw new VenueError({ kind: "network", status: response.status, endpoint, message });
    }

    const parsed = wire.attemptJson(text);
    if (!response.ok) throw refusal(response.status, "value" in parsed ? parsed.value : undefined, endpoint);
    if ("problem" in parsed) {
      // UX learnings 9.9: a base URL that reaches a web server gets a page back, not the gateway.
      const page = text.trimStart().startsWith("<");
      const detail = page ? "an HTML page, so VENUE_GATEWAY_URL is not the gateway" : parsed.problem;
      throw unreadable(endpoint, response.status, detail);
    }
    try {
      return read(parsed.value, endpoint);
    } catch (error) {
      throw unreadable(endpoint, response.status, toastTitle(error));
    }
  };

  // api.md §2: a market id goes into the path as it is; the gateway does not percent-decode paths.
  const at = (id: string): string => {
    if (MARKET.test(id)) return id;
    throw new VenueError({ kind: "invalid", message: `${id} is not a market id <base>_<quote>` });
  };

  const book = (market: string, depth?: number, signal?: AbortSignal) =>
    call("GET", `/markets/${at(market)}/book`, wire.parseBook, {
      query: { depth }, signal, cache: depth === 20 || depth === 200 ? "no-store" : undefined,
    });
  const trades = (market: string, limit?: number, signal?: AbortSignal) =>
    call("GET", `/markets/${at(market)}/trades`, wire.parseTrades, { query: { limit }, signal, cache: "no-store" });

  return {
    health: (signal?: AbortSignal) => call("GET", "/healthz", wire.parseHealth, { signal, cache: "no-store" }),
    markets: (signal?: AbortSignal) => call("GET", "/markets", wire.parseMarkets, { signal }),
    book,
    trades,
    // api.md §3 has no ticker endpoint: the best levels from the book, the last fill from trades,
    // and the older of the two seqs, since that is all both reads together can vouch for.
    ticker: async (market: string): Promise<wire.Ticker & { seq: number }> => {
      const [levels, recent] = await Promise.all([book(market, 1), trades(market, 1)]);
      const last = recent.trades.length ? recent.trades[recent.trades.length - 1] : null;
      return {
        seq: Math.min(levels.seq, recent.seq),
        market,
        bid: levels.bids.length ? levels.bids[0].price : null,
        ask: levels.asks.length ? levels.asks[0].price : null,
        last_price: last ? last.price : null,
        last_lots: last ? last.lots : null,
      };
    },
    challenge: (proxy: string, signal?: AbortSignal) => call("POST", "/auth/challenge", wire.parseChallenge, { body: { proxy }, signal }),
    session: (body: SessionBody, signal?: AbortSignal) => call("POST", "/auth/session", wire.parseSession, { body, signal }),
    // api.md §9: main may be left out, and then the session's own account is read.
    orders: (token: string, query: { main?: string; limit?: number; offset?: number } = {}, signal?: AbortSignal) =>
      call("GET", "/orders", wire.parseAccountOrders, { token, query, signal, cache: "no-store" }),
    balances: (token: string, main?: string, signal?: AbortSignal) =>
      call("GET", "/balances", wire.parseBalances, { token, query: { main }, signal, cache: "no-store" }),
    accountTrades: (token: string, query: { main?: string; limit?: number } = {}) =>
      call("GET", "/trades", wire.parseAccountTrades, { token, query }),
    withdrawalProof: (token: string, snapshotId: number, index: number) =>
      call(
        "GET",
        `/withdrawals/${whole(snapshotId, "snapshot id")}/${whole(index, "index")}/proof`,
        wire.parseProof,
        { token }
      ),
    placeOrder: (body: OrderBody) => call("POST", "/orders", wire.parseWriteReply, { body }),
    cancelOrder: ({ order_id, body }: SignedCancel, signal?: AbortSignal) =>
      call("DELETE", `/orders/${whole(order_id, "order id")}`, wire.parseWriteReply, { body, signal }),
    cancelAll: (body: BulkCancelBody) => call("DELETE", "/orders", wire.parseWriteReply, { body }),
    requestWithdrawal: (body: WithdrawBody, signal?: AbortSignal) => call("POST", "/withdrawals", wire.parseWriteReply, { body, signal }),
    // Pallet spec §18.14 ruling 77: the gateway's sponsor, from the next venue release (sponsor.ts).
    sponsorRegister: (body: RegisterBody) => call("POST", "/sponsor/register", wire.parseSponsorReply, { body }),
  };
};
