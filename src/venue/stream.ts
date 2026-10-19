// The six streams (api.md §12): a snapshot first, then updates in log order, a resync when lagged,
// and a reconnect that never gives up (UX learnings 7.2e).
import { retryDelayMs } from "@orderbook/core/helpers/streamHealth";

import { MARKET } from "./codec";
import { VenueError, asVenueError, isTransient } from "./errors";
import { parseStreamMessage, type StreamData, type StreamName, type Ticker, type Trade } from "./wire";

export type StreamState = {
  book: StreamData["book"];
  trades: StreamData["trades"];
  ticker: { seq: number; tickers: Record<string, Ticker & { seq: number }> };
  orders: StreamData["orders"];
  balances: StreamData["balances"];
  withdrawals: StreamData["withdrawals"];
};

// Fills kept per trades stream; the oldest go first (UX learnings 4.6).
export const TRADES_KEPT = 100;

// One entry can fill against several makers, so a fill is its seq and both order ids.
const tradeKey = (t: Trade) => `${t.seq}:${t.maker_order_id}:${t.taker_order_id}`;

type Reducer<N extends StreamName> = (
  state: StreamState[N] | null,
  message: StreamData[N],
  snapshot: boolean,
  kept: number
) => StreamState[N];

// api.md §12: book, orders and balances messages are whole; an older one than the state is stale.
const whole = <S extends { seq: number }>(state: S | null, message: S, snapshot: boolean): S =>
  snapshot || state === null || message.seq >= state.seq ? message : state;

const REDUCERS: { [N in StreamName]: Reducer<N> } = {
  book: whole,
  orders: whole,
  balances: whole,
  // A lane can move on chain without a log entry, so a newer message may carry the same seq.
  withdrawals: whole,
  // The all-markets ticker interleaves markets, so the seq rule holds per market.
  ticker: (state, message, snapshot) => {
    const tickers = snapshot || state === null ? {} : { ...state.tickers };
    for (const t of message.tickers) {
      const held = tickers[t.market];
      if (snapshot || !held || message.seq >= held.seq) tickers[t.market] = { ...t, seq: message.seq };
    }
    return { seq: Math.max(snapshot || state === null ? 0 : state.seq, message.seq), tickers };
  },
  // Fills are events, not state: merged by identity, kept in log order, the oldest dropped first.
  trades: (state, message, snapshot, kept) => {
    const held = snapshot || state === null ? [] : state.trades;
    const seen = new Set(held.map(tradeKey));
    const fresh = message.trades.filter((t) => !seen.has(tradeKey(t)));
    if (state !== null && !snapshot && fresh.length === 0) return state;
    const trades = [...held, ...fresh].sort((a, b) => a.seq - b.seq).slice(-kept);
    const seq = Math.max(snapshot || state === null ? 0 : state.seq, message.seq);
    return { seq, market: message.market, trades };
  },
};

// A connection's first message is a snapshot and replaces what was held (api.md §12).
export const reduce = <N extends StreamName>(
  name: N,
  state: StreamState[N] | null,
  message: StreamData[N],
  snapshot: boolean,
  kept = TRADES_KEPT
): StreamState[N] => REDUCERS[name](state, message, snapshot, kept);

const invalid = (message: string): never => {
  throw new VenueError({ kind: "invalid", message });
};

// api.md §12: market= is required for book and trades; an account stream given one would match nothing.
export const streamUrl = (wsBase: string, name: StreamName, market?: string): string => {
  const perMarket = name === "book" || name === "trades";
  const perAccount = name === "orders" || name === "balances" || name === "withdrawals";
  if (market === undefined && perMarket) invalid(`the ${name} stream needs a market`);
  if (market !== undefined && perAccount) invalid(`the ${name} stream is one account's, not one market's`);
  if (market !== undefined && !MARKET.test(market)) invalid(`${market} is not a market id <base>_<quote>`);
  return `${wsBase.replace(/\/+$/, "")}/v1/ws/${name}${market === undefined ? "" : `?market=${market}`}`;
};

export type SocketLike = Pick<WebSocket, "onmessage" | "onclose" | "onerror" | "close">;

// Opens one socket; an account stream also carries its session token (api.md §4).
export type Transport = (url: string, token: string | null) => SocketLike;

// A browser cannot set the authorization header, so the token rides in the subprotocol list
// `venue-session, <token>`, which the gateway takes as the header and answers with `venue-session`.
export const SESSION_PROTOCOL = "venue-session";

export const browserTransport: Transport = (url, token) =>
  token === null ? new WebSocket(url) : new WebSocket(url, [SESSION_PROTOCOL, token]);

type HeaderSocket = new (url: string, options: { headers: Record<string, string> }) => SocketLike;

// Outside a browser the token goes in the authorization header (api.md §4), for example with ws.
export const headerTransport =
  (Socket: HeaderSocket): Transport =>
  (url, token) =>
    new Socket(url, { headers: token === null ? {} : { authorization: `Bearer ${token}` } });

// The gateway sends a heartbeat after 15 s of quiet, so 45 s without any message is a dead socket.
export const SILENCE_MS = 45_000;

// failed is final: the transport or the token cannot work as configured, so it is not retried.
export type StreamStatus = "connecting" | "live" | "reconnecting" | "failed" | "closed";

export type StreamView<N extends StreamName> = {
  state: StreamState[N] | null;
  status: StreamStatus;
  // Lagged or reconnecting: what is held may be behind the log (UX learnings 7.2e).
  stale: boolean;
  error: VenueError | null;
};

export type StreamOptions<N extends StreamName> = {
  name: N;
  url: string;
  onChange: (view: StreamView<N>) => void;
  // api.md §4: the account streams need a session token, asked for again before every connection.
  // A gateway that no longer knows a token refuses the upgrade, which a browser cannot read, so
  // the token of a connection that ended before its first message is named as refused.
  token?: (refused?: string) => Promise<string>;
  // api.md §12: the matching GET; without one the stream is reopened, whose first message is a snapshot.
  resync?: () => Promise<StreamData[N]>;
  transport?: Transport;
  kept?: number;
  delay?: (attempt: number) => number;
};

export const openStream = <N extends StreamName>(o: StreamOptions<N>) => {
  const transport = o.transport ?? browserTransport;
  const delay = o.delay ?? retryDelayMs;
  let view: StreamView<N> = { state: null, status: "connecting", stale: false, error: null };
  let socket: SocketLike | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let silence: ReturnType<typeof setTimeout> | undefined;
  let generation = 0;
  let attempt = 0;
  let snapshot = true;
  let resyncing = false;
  let closed = false;
  let warned = false;
  // The token the last connection used, and whether that connection heard anything.
  let used: string | null = null;
  let heard = false;

  // UX learnings 7.2e: a listener that throws must not stop the reconnect that follows it.
  const emit = (next: Partial<StreamView<N>>) => {
    view = { ...view, ...next };
    try {
      o.onChange(view);
    } catch (error) {
      console.error(`[venue] a listener of the ${o.name} stream failed:`, error);
    }
  };

  const drop = () => {
    clearTimeout(timer);
    clearTimeout(silence);
    if (!socket) return;
    socket.onmessage = socket.onclose = socket.onerror = null;
    socket.close();
    socket = null;
  };

  // UX learnings 7.2e: retry for ever, with the capped backoff of core/helpers/streamHealth.
  const retry = (error: VenueError) => {
    drop();
    if (closed) return;
    emit({ status: view.state ? "reconnecting" : "connecting", stale: view.state !== null, error });
    timer = setTimeout(() => void connect(), delay(attempt++));
  };

  // Any message proves the socket alive; 45 s of none closes it and reconnects.
  const listen = () => {
    clearTimeout(silence);
    const message = `the ${o.name} stream was silent for ${SILENCE_MS / 1000} s`;
    silence = setTimeout(() => retry(new VenueError({ kind: "network", message })), SILENCE_MS);
  };

  const connect = async () => {
    const mine = ++generation;
    let token: string | null = null;
    if (o.token) {
      try {
        token = await o.token(used !== null && !heard ? used : undefined);
      } catch (error) {
        const failure = asVenueError(error);
        if (closed || mine !== generation) return;
        return isTransient(failure) ? retry(failure) : emit({ status: "failed", error: failure });
      }
    }
    if (closed || mine !== generation) return;
    try {
      socket = transport(o.url, token);
    } catch (error) {
      return emit({ status: "failed", error: asVenueError(error, "config") });
    }
    snapshot = true;
    used = token;
    heard = false;
    listen();
    socket.onmessage = (event) => receive(event.data);
    socket.onclose = () => retry(new VenueError({ kind: "network", message: `the ${o.name} stream closed` }));
    // A browser follows an error with a close; the WebSocket built into Node sends no close after
    // a refused upgrade. Either starts the retry, and the first detaches both.
    socket.onerror = () => retry(new VenueError({ kind: "network", message: `the ${o.name} stream failed` }));
  };

  // api.md §12: a lagged subscriber resynchronises with the matching GET, or by reopening.
  const resync = () => {
    if (!o.resync) {
      drop();
      attempt = 0;
      emit({ status: "reconnecting", stale: true });
      return void connect();
    }
    emit({ stale: true });
    if (resyncing) return;
    resyncing = true;
    o.resync().then(
      (message) => {
        resyncing = false;
        if (closed) return;
        emit({ state: reduce(o.name, view.state, message, false, o.kept), stale: view.status !== "live" });
      },
      (error) => {
        resyncing = false;
        if (!closed) emit({ error: asVenueError(error) });
      }
    );
  };

  const receive = (data: unknown) => {
    heard = true;
    listen();
    let message: StreamData[N] | { lagged: number } | { heartbeat: number };
    try {
      message = parseStreamMessage(o.name, data);
    } catch (error) {
      // UX learnings 7.2e and 8.0: an unreadable message costs that message, said once per stream.
      if (!warned) {
        console.warn(`[venue] the ${o.name} stream dropped a message: ${asVenueError(error).message}`);
      }
      warned = true;
      return;
    }
    if ("heartbeat" in message) return;
    if ("lagged" in message) return resync();
    const state = reduce(o.name, view.state, message, snapshot, o.kept);
    if (snapshot) {
      snapshot = false;
      attempt = 0;
      emit({ state, status: "live", stale: false, error: null });
    } else if (state !== view.state) {
      emit({ state });
    }
  };

  void connect();

  return {
    view: (): StreamView<N> => view,
    close: (): void => {
      closed = true;
      drop();
      emit({ status: "closed" });
    },
  };
};

// One state of a stream, for a read with no GET behind it (api.md §12, the withdrawals): open,
// take the snapshot, close. An error before it ends the read; nothing in `ms` is a network error.
export const readOnce = <N extends StreamName>(
  o: Omit<StreamOptions<N>, "onChange">,
  ms = 15_000
): Promise<StreamState[N]> =>
  new Promise((resolve, reject) => {
    let done = false;
    let stream: { close: () => void } | null = null;
    const finish = (settle: () => void) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      stream?.close();
      settle();
    };
    const message = `the ${o.name} stream sent nothing in ${ms / 1000} s`;
    const timer = setTimeout(() => finish(() => reject(new VenueError({ kind: "network", message }))), ms);
    stream = openStream<N>({
      ...o,
      onChange: (view) => {
        const { state, error } = view;
        if (state) finish(() => resolve(state));
        else if (error) finish(() => reject(error));
      },
    });
    if (done) stream.close();
  });
