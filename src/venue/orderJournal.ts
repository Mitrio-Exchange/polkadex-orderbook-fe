// One unresolved signed request per main wallet, chain and venue. This is a local
// recovery record, not a retry queue. A client id is correlation, not idempotency.
import { encodeOrder, sameAccount, ss58 } from "./codec";
import { VenueError, definiteOrderFailure } from "./errors";
import type { OrderBody } from "./signer";
import { parseHistoryOrder, parseWriteReply, type HistoryOrder, type WriteReply } from "./wire";
import { ORDER_RECOVERY as T } from "@/copy/orderRecovery";

export const ORDER_JOURNAL_EVENT = "venue-order-journal";
export type OrderAttempt = {
  version: 1; createdAt: number; body: OrderBody;
  state: "pending" | "answered" | "refused" | "matched";
  reply: WriteReply | null; match: HistoryOrder | null;
  refusal: { kind: string; reason: string | null; status: number | null } | null;
  acknowledged: boolean;
};
export type OrderLock = <T>(key: string, action: () => Promise<T>) => Promise<T>;

export const withBrowserOrderLock = async <Result>(key: string, action: () => Promise<Result>,
  locks: LockManager | null | undefined = globalThis.navigator?.locks): Promise<Result> => {
  if (!locks) throw new VenueError({ kind: "invalid", reason: "order_coordination", message: T.noLocks });
  return locks.request(key, { mode: "exclusive", ifAvailable: true }, async (lock) => {
    if (!lock) throw new VenueError({ kind: "network", reason: "order_pending", message: T.otherTab });
    return action();
  });
};

export const matchOrderAttempt = (body: OrderBody, history: HistoryOrder[]): HistoryOrder | null => {
  const matches = history.filter((h) => h.client_id.toLowerCase() === body.client_id.toLowerCase());
  if (matches.length !== 1) return null;
  const h = matches[0];
  const type = body.order_type;
  return h.market === body.market && h.side === body.side && h.qty === type.qty &&
    (type.type === "market" ? h.price === null && h.tif === null && h.post_only === null :
      h.price === type.price && h.tif === type.tif && h.post_only === type.post_only) ? h : null;
};

// api.md §5: a 202 the core rejected was logged and refused; it never reads as done.
export const consistentRejection = (reply: WriteReply, after: number) => {
  const [effect] = reply.outcome;
  return reply.logged && !!reply.rejected?.trim() && Number.isSafeInteger(reply.seq) && reply.seq > after &&
    (reply.outcome.length === 0 || (reply.outcome.length === 1 && "rejected" in effect &&
      effect.rejected === reply.rejected && effect.seq === reply.seq));
};

// Acceptance alone does not tell the user whether anything traded. Require a
// complete, consistent outcome before clearing the durable pending record.
export const orderReplyKnown = (reply: WriteReply, body: OrderBody, lot: bigint, tick = 1n): boolean => {
  if (!reply.logged || !Number.isSafeInteger(reply.seq) || reply.seq <= 0 || reply.outcome.some((e) => "effect" in e)) return false;
  if (reply.rejected !== null) return consistentRejection(reply, 0);
  if (reply.outcome.some((e) => "rejected" in e || "bulk_cancelled" in e || "withdrawal_recorded" in e)) return false;
  const accepted = reply.outcome.filter((e) => "accepted" in e);
  if (accepted.length !== 1) return false;
  const a = accepted[0];
  if (a.accepted !== reply.seq || a.market !== body.market || a.side !== body.side ||
    BigInt(a.lots) * lot !== BigInt(body.order_type.qty)) return false;
  const ordered = BigInt(a.lots);
  const fills = reply.outcome.filter((e) => "filled" in e);
  // Within one entry a maker/taker pair identifies one execution.
  const makers = new Set<number>();
  for (const { filled: f } of fills) {
    if (f.taker_order_id !== reply.seq || f.maker_order_id <= 0 || f.maker_order_id >= reply.seq ||
        makers.has(f.maker_order_id)) return false;
    makers.add(f.maker_order_id);
    const lots = BigInt(f.lots);
    const price = BigInt(f.price);
    if (price <= 0n || tick <= 0n || price % tick !== 0n || lots <= 0n || BigInt(f.base_amount) !== lots * lot || BigInt(f.quote_amount) !== lots * price ||
      BigInt(f.maker_fee) > BigInt(body.side === "buy" ? f.quote_amount : f.base_amount) ||
      BigInt(f.taker_fee) > BigInt(body.side === "buy" ? f.base_amount : f.quote_amount)) return false;
    if (body.order_type.type === "limit" && (body.side === "buy" ? price > BigInt(body.order_type.price) : price < BigInt(body.order_type.price))) return false;
  }
  const filled = fills.reduce((sum, e) => sum + BigInt(e.filled.lots), 0n);
  if (ordered <= 0n || filled > ordered) return false;
  const resting = reply.outcome.filter((e) => "resting" in e);
  if (resting.some(e => e.resting !== reply.seq)) return false;
  // Earlier maker closures are separate from the incoming order.
  const closures = reply.outcome.filter((e) => "closed" in e);
  if (closures.some(e => e.closed <= 0 || e.closed > reply.seq)) return false;
  const closes = closures.filter(e => e.closed === reply.seq);
  if (closes.length > 1) return false;
  const [closed] = closes;
  const canRest = body.order_type.type === "limit" && body.order_type.tif === "gtc";
  if (body.order_type.type === "limit" && (body.order_type.post_only && filled !== 0n ||
    body.order_type.tif === "fok" && filled !== 0n && filled !== ordered)) return false;
  if (resting.length) return canRest && !closed && resting.length === 1 &&
    "remaining_lots" in resting[0] && BigInt(resting[0].remaining_lots) > 0n && BigInt(resting[0].remaining_lots) + filled === ordered;
  if (!closed) return filled === ordered;
  if (closed.reason === "Filled") return filled === ordered;
  return filled < ordered && ["Remainder", "SelfTrade", "Expired", "Cancelled"].includes(closed.reason);
};

const validBody = (body: OrderBody): boolean => {
  if (!body || !["buy", "sell"].includes(body.side) || !body.order_type ||
    !["market", "limit"].includes(body.order_type.type) ||
    typeof body.order_type.qty !== "string" ||
    !/^0x[0-9a-f]{32}$/i.test(body.client_id) || /^0x0{32}$/.test(body.client_id) ||
    !/^0x[0-9a-f]{128}$/i.test(body.signature)) return false;
  if (body.order_type.type === "limit" && (typeof body.order_type.price !== "string" ||
    !["gtc", "ioc", "fok"].includes(body.order_type.tif) || typeof body.order_type.post_only !== "boolean")) return false;
  encodeOrder(body);
  return true;
};

export const makeOrderJournal = (deps: { genesisHash: string; venueId: number; main: string; storage?: Storage }) => {
  const key = `venue-order:v1:${deps.genesisHash.toLowerCase()}:${deps.venueId}:${ss58(deps.main)}`;
  const storage = () => deps.storage ?? globalThis.localStorage;
  const read = (): OrderAttempt | null => {
    try {
      const text = storage().getItem(key);
      if (text === null) return null;
      const a = JSON.parse(text) as OrderAttempt;
      if (a.version !== 1 || !validBody(a.body) || !sameAccount(a.body.main, deps.main) ||
        !Number.isSafeInteger(a.createdAt) || a.createdAt < 0 || typeof a.acknowledged !== "boolean" ||
        !["pending", "answered", "refused", "matched"].includes(a.state) ||
        (a.state === "pending" && a.acknowledged)) throw new Error("bad record");
      if (a.reply !== null) a.reply = parseWriteReply(a.reply, "saved trade reply");
      if (a.match !== null) a.match = parseHistoryOrder(a.match, "saved history observation");
      if (a.state === "answered" && (!a.reply?.logged || a.reply.rejected !== null ||
        !a.reply.outcome.some((e) => "accepted" in e && e.accepted === a.reply?.seq && e.market === a.body.market && e.side === a.body.side) ||
        a.reply.outcome.some((e) => "effect" in e))) throw new Error("bad reply");
      if (a.state === "matched" && (!a.match || !matchOrderAttempt(a.body, [a.match]))) throw new Error("bad match");
      if (a.state === "refused" && !(a.reply?.logged && a.reply.rejected) && !definiteOrderFailure(a.refusal?.kind ?? "")) throw new Error("bad refusal");
      return a;
    } catch { throw new VenueError({ kind: "config", reason: "order_storage", message: T.readFailed }); }
  };
  const write = (a: OrderAttempt, beforeSend = false): OrderAttempt => {
    try { storage().setItem(key, JSON.stringify(a)); }
    catch { throw new VenueError({ kind: beforeSend ? "invalid" : "network", reason: "order_storage", message: beforeSend ? T.storage : T.storageAfterSend }); }
    if (typeof window !== "undefined") window.dispatchEvent(new Event(ORDER_JOURNAL_EVENT));
    return a;
  };
  const expected = (id: string): OrderAttempt => {
    const a = read();
    if (!a || a.body.client_id !== id) throw new VenueError({ kind: "network", reason: "order_changed", message: T.changed });
    return a;
  };
  const pending = (): void => {
    if (read()?.state === "pending") throw new VenueError({ kind: "network", reason: "order_pending", message: T.blocked });
  };
  return {
    key, read, assertClear: pending,
    begin: (body: OrderBody, createdAt: number): OrderAttempt => {
      pending();
      if (!validBody(body) || !sameAccount(body.main, deps.main)) throw new VenueError({ kind: "invalid", message: T.changed });
      return write({ version: 1, createdAt, body, state: "pending", reply: null, match: null, refusal: null, acknowledged: false }, true);
    },
    reply: (id: string, reply: WriteReply, known: boolean): OrderAttempt => {
      const a = expected(id);
      const resolved = reply.logged && known;
      return write({ ...a, reply, state: resolved ? reply.rejected ? "refused" : "answered" : "pending", acknowledged: resolved });
    },
    refuse: (id: string, refusal: OrderAttempt["refusal"]): OrderAttempt =>
      write({ ...expected(id), state: "refused", refusal, acknowledged: true }),
    match: (id: string, match: HistoryOrder): OrderAttempt => {
      const a = expected(id);
      if (!matchOrderAttempt(a.body, [match])) throw new VenueError({ kind: "network", reason: "order_changed", message: T.changed });
      return write({ ...a, state: "matched", match, acknowledged: false });
    },
    acknowledge: (id: string): OrderAttempt => {
      const a = expected(id);
      if (a.state === "pending") throw new VenueError({ kind: "network", reason: "order_pending", message: T.blocked });
      return write({ ...a, acknowledged: true });
    },
  };
};
