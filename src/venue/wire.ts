// Every gateway reply and stream message, read by total functions into the gateway's own field
// names (api.md §4, §5, §7, §8, §9, §12, §14). A shape this client does not expect is a malformed
// reply, never half a value (UX learnings 7.2b). The types are derived from the readers.
import { isHex } from "@polkadot/util";
import { decodeAddress } from "@polkadot/util-crypto";

import { toastTitle } from "@/lib/notify/toastTitle";

import { ASSET, MARKET, decodeWithdrawal, sameAccount, type WithdrawalLeaf } from "./codec";
import { VenueError } from "./errors";

export type Read<T> = (value: unknown, where: string) => T;

const bad = (where: string, what: string): never => {
  throw new VenueError({ kind: "malformed", message: `${where} ${what}` });
};

const object = (value: unknown, where: string): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : bad(where, "is not an object");

// api.md §2: ids, nonces, seq, blocks and basis points are JSON numbers; amounts are decimal strings.
const int: Read<number> = (v, where) =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : bad(where, "is not a whole number");
const flag: Read<boolean> = (v, where) => (typeof v === "boolean" ? v : bad(where, "is not true or false"));
const text: Read<string> = (v, where) => (typeof v === "string" ? v : bad(where, "is not text"));
const AMOUNT = /^(0|[1-9][0-9]{0,38})$/;
const amt: Read<string> = (v, where) =>
  typeof v === "string" && AMOUNT.test(v) && BigInt(v) < 1n << 128n
    ? v
    : bad(where, "is not a decimal amount");
const asset: Read<string> = (v, where) =>
  typeof v === "string" && ASSET.test(v) ? v : bad(where, "is not an asset");
const market: Read<string> = (v, where) =>
  typeof v === "string" && MARKET.test(v) ? v : bad(where, "is not a market id");
const hex =
  (bytes?: number): Read<string> =>
  (v, where) =>
    typeof v === "string" && isHex(v, bytes === undefined ? -1 : bytes * 8)
      ? v.toLowerCase()
      : bad(where, `is not ${bytes ?? "some"} bytes of hex`);

// api.md §2: accounts are SS58 on the wire.
const account: Read<string> = (v, where) => {
  if (typeof v !== "string") return bad(where, "is not an account");
  let bytes: Uint8Array;
  try {
    bytes = decodeAddress(v);
  } catch (error) {
    return bad(where, `is not an account: ${toastTitle(error)}`);
  }
  return bytes.length === 32 ? v : bad(where, "is not a 32-byte account");
};

const oneOf =
  <T extends string>(...options: T[]): Read<T> =>
  (v, where) =>
    options.includes(v as T) ? (v as T) : bad(where, `is not one of ${options.join(", ")}`);
const nullable =
  <T>(read: Read<T>): Read<T | null> =>
  (v, where) =>
    v === null || v === undefined ? null : read(v, where);
const list =
  <T>(read: Read<T>): Read<T[]> =>
  (v, where) =>
    Array.isArray(v) ? v.map((item, i) => read(item, `${where}[${i}]`)) : bad(where, "is not a list");
const shape =
  <S extends Record<string, Read<unknown>>>(spec: S): Read<{ [K in keyof S]: ReturnType<S[K]> }> =>
  (v, where) => {
    const o = object(v, where);
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(spec)) out[key] = spec[key](o[key], `${where}.${key}`);
    return out as { [K in keyof S]: ReturnType<S[K]> };
  };

// api.md §1: every reply is JSON; one that is not is carried as a problem, never as a value.
export const attemptJson = (body: string): { value: unknown } | { problem: string } => {
  try {
    return { value: JSON.parse(body) };
  } catch (error) {
    return { problem: toastTitle(error, "not JSON") };
  }
};

const side = oneOf("buy", "sell");
const level = shape({ price: amt, lots: amt });
const balance = shape({ asset, free: amt, reserved: amt });
const ticker = shape({
  market,
  bid: nullable(amt),
  ask: nullable(amt),
  last_price: nullable(amt),
  last_lots: nullable(amt),
});

// api.md §8, a trade; maker_fee and taker_fee are each in the asset that side received.
const trade = shape({
  seq: int,
  ts_ms: int,
  market,
  price: amt,
  lots: amt,
  base_amount: amt,
  quote_amount: amt,
  maker_order_id: int,
  taker_order_id: int,
  maker_side: side,
  maker: account,
  taker: account,
  maker_fee: amt,
  taker_fee: amt,
});

// api.md §9: orders is state, read from the book.
const restingOrder = shape({
  order_id: int,
  market,
  side,
  price: amt,
  remaining_lots: amt,
  reserved: amt,
  client_id: hex(16),
  expires_at_ms: nullable(int),
});

// api.md §9: history is derived from the query store; a market order has no price, tif or post_only.
const historyOrder = shape({
  order_id: int,
  ts_ms: int,
  market,
  side,
  price: nullable(amt),
  qty: amt,
  tif: nullable(oneOf("gtc", "ioc", "fok")),
  post_only: nullable(flag),
  outcome: oneOf("resting", "filled", "closed", "rejected"),
  filled_lots: amt,
  client_id: hex(16),
});

export type Level = ReturnType<typeof level>;
export type Balance = ReturnType<typeof balance>;
export type Ticker = ReturnType<typeof ticker>;
export type Trade = ReturnType<typeof trade>;
export type RestingOrder = ReturnType<typeof restingOrder>;
export type HistoryOrder = ReturnType<typeof historyOrder>;
export const parseHistoryOrder = historyOrder;

// api.md §14: the public health body is exactly five fields.
export const parseHealth = shape({
  role: text,
  last_ingress_nonce: int,
  chain_lag: int,
  order_entry_open: flag,
  fatal: flag,
});

// api.md §8.
export const parseMarkets = shape({
  seq: int,
  markets: list(
    shape({
      id: market,
      base: asset,
      quote: asset,
      tick: amt,
      lot: amt,
      min_notional: amt,
      maker_fee_bps: int,
      taker_fee_bps: int,
      enabled: flag,
    })
  ),
});
export const parseBook = shape({ seq: int, market, bids: list(level), asks: list(level) });
export const parseTrades = shape({ seq: int, market, trades: list(trade) });

// api.md §4.
export const parseChallenge = shape({
  challenge: hex(32),
  expires_at_ms: int,
  chain_genesis_hash: hex(32),
  venue_id: int,
});
export const parseSession = shape({ token: hex(32), main: account, proxy: account, expires_at_ms: int });

// api.md §9; nonce and withdrawal_nonce are the last nonces the account's trading and withdrawal
// counters used (api.md §6, ruling 73).
const accountOrders = shape({
  seq: int,
  main: account,
  nonce: int,
  withdrawal_nonce: nullable(int),
  total_orders: int,
  offset: int,
  limit: int,
  orders: list(restingOrder),
  history: list(historyOrder),
});
// UX learnings 7.2b: a gateway from before ruling 73 sends no withdrawal_nonce; it has one counter,
// which its withdrawals count from too.
export const parseAccountOrders = (v: unknown, where: string) => {
  const o = accountOrders(v, where);
  return { ...o, withdrawal_nonce: o.withdrawal_nonce ?? o.nonce };
};
export const parseBalances = shape({ seq: int, main: account, balances: list(balance) });
export const parseAccountTrades = shape({ seq: int, main: account, trades: list(trade) });

export type Market = ReturnType<typeof parseMarkets>["markets"][number];
export type Health = ReturnType<typeof parseHealth>;
export type Challenge = ReturnType<typeof parseChallenge>;
export type SessionGrant = ReturnType<typeof parseSession>;
export type AccountOrders = ReturnType<typeof parseAccountOrders>;

// api.md §7: status and slow_lane_opens_at are null until the sequencer has read the chain's record.
const proof = shape({
  seq: int,
  snapshot_id: int,
  index: int,
  accepted: flag,
  status: nullable(oneOf("accepted", "disputed", "revoked")),
  slow_lane_opens_at: nullable(int),
  withdrawal: hex(),
  account,
  asset,
  amount: amt,
  proof: list(hex(32)),
});

export type WithdrawalProof = ReturnType<typeof proof> & { leaf: WithdrawalLeaf };

// api.md §7: the leaf goes into claim_withdrawal as it stands, so it must say what the fields say.
export const parseProof: Read<WithdrawalProof> = (v, where) => {
  const p = proof(v, where);
  let leaf: WithdrawalLeaf;
  try {
    leaf = decodeWithdrawal(p.withdrawal);
  } catch (error) {
    return bad(`${where}.withdrawal`, `is not a Withdrawal: ${toastTitle(error)}`);
  }
  const agrees =
    leaf.index === p.index &&
    sameAccount(leaf.account, p.account) &&
    sameAccount(leaf.withdrawal_id.account, p.account) &&
    leaf.asset === p.asset &&
    leaf.amount === p.amount;
  return agrees
    ? { ...p, leaf }
    : bad(`${where}.withdrawal`, "disagrees with the index, account, asset or amount beside it");
};

const fill = shape({
  maker_order_id: int,
  taker_order_id: int,
  price: amt,
  lots: amt,
  base_amount: amt,
  quote_amount: amt,
  maker_fee: amt,
  taker_fee: amt,
});

// api.md §5.1: the core's own effect list, rendered by the gateway's render_effect.
const EFFECTS = {
  accepted: shape({ accepted: int, market, side, lots: amt }),
  resting: shape({ resting: int, remaining_lots: amt }),
  closed: shape({ closed: int, reason: text }),
  filled: shape({ filled: fill }),
  withdrawal_recorded: shape({ withdrawal_recorded: shape({ index: int, asset, amount: amt }) }),
  rejected: shape({ rejected: text, seq: int }),
  bulk_cancelled: shape({ bulk_cancelled: int, market: nullable(market) }),
};

export type Effect =
  | { [K in keyof typeof EFFECTS]: ReturnType<(typeof EFFECTS)[K]> }[keyof typeof EFFECTS]
  | { effect: string };

// An effect this client does not know is kept as text, so a logged write never reads as failed.
const effect: Read<Effect> = (v, where) => {
  const o = object(v, where);
  const [kind, other] = (Object.keys(EFFECTS) as (keyof typeof EFFECTS)[]).filter((key) => key in o);
  if (other || (kind && "effect" in o)) return bad(where, "has conflicting effect tags");
  if (kind) return EFFECTS[kind](o, where);
  return { effect: typeof o.effect === "string" ? o.effect : JSON.stringify(o) };
};

// api.md §5.1: seq is the entry's position and an order's identity; rejected is the core's verdict.
export const parseWriteReply = shape({
  seq: int,
  logged: flag,
  rejected: nullable(text),
  outcome: list(effect),
});
export type WriteReply = ReturnType<typeof parseWriteReply>;

// Pallet spec §18.14 ruling 77: the sponsor endpoint's reply is the next venue release's to define, so
// any JSON object is taken as it is; the registration itself is read on chain once final.
export const parseSponsorReply: Read<Record<string, unknown>> = (v, where) => object(v, where);

export type StreamName = "book" | "trades" | "ticker" | "orders" | "balances" | "withdrawals";

// api.md §7, §12: one account's leaves in the snapshots the venue holds, where each snapshot stands
// for a claim (null until the sequencer has read the chain), and its requests still pending.
const leaf = shape({
  snapshot_id: int,
  index: int,
  asset,
  amount: amt,
  accepted: flag,
  status: nullable(oneOf("accepted", "disputed", "revoked")),
  slow_lane_opens_at: nullable(int),
});
const pendingWithdrawal = shape({ asset, amount: amt });
export const parseWithdrawals = shape({ seq: int, main: account, withdrawals: list(leaf), pending: list(pendingWithdrawal) });
export type WithdrawalLeafView = ReturnType<typeof leaf>;

// api.md §12, one message of each stream; a single fill or ticker arrives as a list of one.
export type StreamData = {
  book: { seq: number; market: string; bids: Level[]; asks: Level[] };
  trades: { seq: number; market: string; trades: Trade[] };
  ticker: { seq: number; tickers: Ticker[] };
  orders: { seq: number; main: string; orders: RestingOrder[] };
  balances: { seq: number; main: string; balances: Balance[] };
  withdrawals: ReturnType<typeof parseWithdrawals>;
};

const READERS: { [N in StreamName]: Read<StreamData[N]> } = {
  book: parseBook,
  trades: (v, where) => {
    const o = object(v, where);
    if ("trades" in o) return parseTrades(o, where);
    const one = trade(o, where);
    return { seq: one.seq, market: one.market, trades: [one] };
  },
  ticker: (v, where) => {
    const o = object(v, where);
    return "tickers" in o
      ? shape({ seq: int, tickers: list(ticker) })(o, where)
      : { seq: int(o.seq, `${where}.seq`), tickers: [ticker(o, where)] };
  },
  orders: shape({ seq: int, main: account, orders: list(restingOrder) }),
  balances: parseBalances,
  withdrawals: parseWithdrawals,
};

// api.md §12: each message names its stream and its seq; {"lagged": n} asks for a resync, and
// {"stream": "heartbeat", "seq": n}, sent after 15 s of quiet on any stream, only says it is alive.
export const parseStreamMessage = <N extends StreamName>(
  name: N,
  data: unknown
): StreamData[N] | { lagged: number } | { heartbeat: number } => {
  if (typeof data !== "string") return bad(name, "message is not text");
  const parsed = attemptJson(data);
  if ("problem" in parsed) return bad(name, `message is not JSON: ${parsed.problem}`);
  const o = object(parsed.value, name);
  if (o.stream === "heartbeat") return { heartbeat: int(o.seq, `${name}.heartbeat.seq`) };
  if (o.stream !== name) return bad(`${name}.stream`, `names ${String(o.stream)}`);
  if ("lagged" in o) return { lagged: int(o.lagged, `${name}.lagged`) };
  return READERS[name](o, name);
};
