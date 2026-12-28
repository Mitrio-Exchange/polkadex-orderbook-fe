import { ss58 } from "./codec";
import { VenueError } from "./errors";
import { parseWriteReply, type AccountOrders, type WriteReply } from "./wire";
import { confirmedStop } from "@/lib/trade/stopTrade";
import { CANCEL_RECOVERY as T } from "@/copy/cancelRecovery";

export const CANCEL_JOURNAL_EVENT = "venue-cancel-journal";
export type CancelAttempt = {
  id: string; orderId: number; createdAt: number;
  state: "pending" | "stopped" | "refused" | "unsent";
  reply: WriteReply | null; acknowledged: boolean;
  /** Why a request without a receipt is over: the exchange had no such waiting trade when the stop
   *  arrived (missing), or a later read showed that the trade still waits, or no longer does. */
  settled?: CancelSettlement;
};
export type CancelSettlement = "missing" | "waiting" | "ended";
export type CancelObservation = "waiting" | "filled" | "closed" | "unknown";
/** `ended`: the trade is not in the complete list of waiting trades. It says nothing about why. */
export type CancelCheck = { state: CancelObservation; ended: boolean; seq: number; checkedAt: number };
const MAX_ATTEMPTS = 100;
const fail = (message: string, reason = "cancel_storage", kind: "invalid" | "network" | "config" = "config"): never => {
  throw new VenueError({ kind, reason, message });
};
const whole = (n: number) => Number.isSafeInteger(n) && n > 0;

/** Recent history has no close reason. Even a terminal row is not a cancel receipt. */
export function cancelObservation(id: number, page: AccountOrders): CancelObservation {
  if (!whole(id) || !Number.isSafeInteger(page.seq) || page.seq < id) return "unknown";
  const resting = page.orders.filter(row => row.order_id === id);
  if (resting.length) {
    const [row] = resting;
    return resting.length === 1 && row.remaining_lots !== "0" && row.price !== "0" ? "waiting" : "unknown";
  }
  const history = page.history.filter(row => row.order_id === id);
  if (history.length !== 1) return "unknown";
  // History describes placement. Only a current book row shows that an order still waits.
  const outcome = history[0].outcome;
  return outcome === "filled" || outcome === "closed" ? outcome : "unknown";
}

/** Waiting trades come in order of their number, a page at a time. One page, read after the trade was
 *  placed, shows that it no longer waits when the page covers its place in the list and lacks it. */
export const leftTheBook = (id: number, page: AccountOrders): boolean => {
  const ids = page.orders.map(row => row.order_id);
  if (!whole(id) || !Number.isSafeInteger(page.seq) || page.seq < id || ids.includes(id) ||
      ids.some((next, i) => i > 0 && next <= ids[i - 1])) return false;
  const startsBefore = page.offset === 0 || (ids.length > 0 && ids[0] < id);
  const endsAfter = page.offset + ids.length === page.total_orders || (ids.length > 0 && ids[ids.length - 1] > id);
  return startsBefore && endsAfter;
};

// Public request metadata only, never a signed cancel or a reusable payload.
// Mutations are called under the same wallet/chain/venue browser lock.
export function makeCancelJournal(deps: { genesisHash: string; venueId: number; main: string; storage?: Storage }) {
  const key = `venue-cancel:v1:${deps.genesisHash.toLowerCase()}:${deps.venueId}:${ss58(deps.main)}`;
  const storage = () => deps.storage ?? globalThis.localStorage;
  const read = (): CancelAttempt[] => {
    try {
      const text = storage().getItem(key); if (text === null) return [];
      if (text.length > 1_000_000) throw Error("oversize");
      const data = JSON.parse(text);
      if (data.version !== 1 || !Array.isArray(data.attempts) || data.attempts.length > MAX_ATTEMPTS) throw Error("format");
      const ids = new Set(); const orders = new Set();
      return data.attempts.map((a: CancelAttempt) => {
        if (!a || typeof a.id !== "string" || !/^[0-9a-f-]{36}$/i.test(a.id) || ids.has(a.id) ||
            !whole(a.orderId) || orders.has(a.orderId) || !Number.isSafeInteger(a.createdAt) || a.createdAt < 0 ||
            !["pending", "stopped", "refused", "unsent"].includes(a.state) || typeof a.acknowledged !== "boolean" ||
            (a.state === "pending" && a.acknowledged)) throw Error("record");
        ids.add(a.id); orders.add(a.orderId);
        const reply = a.reply === null ? null : parseWriteReply(a.reply, "saved stop reply");
        if (a.state === "stopped" ? !reply || !confirmedStop(reply, a.orderId) : reply !== null) throw Error("receipt");
        if (a.settled !== undefined && a.state === "pending") throw Error("settled");
        // A later build may know more reasons. Without one it reads as a plain refusal, not as damage.
        const settled = a.state === "refused" && ["missing", "waiting", "ended"].includes(a.settled!) ? a.settled : undefined;
        return { id: a.id, orderId: a.orderId, createdAt: a.createdAt, state: a.state, reply, acknowledged: a.acknowledged,
          ...(settled === undefined ? {} : { settled }) };
      });
    } catch { return fail(T.readFailed); }
  };
  const write = (attempts: CancelAttempt[], beforeSend = false) => {
    try { storage().setItem(key, JSON.stringify({ version: 1, attempts })); }
    catch { fail(beforeSend ? T.storage : T.storageAfterSend, "cancel_storage", beforeSend ? "invalid" : "network"); }
    if (typeof window !== "undefined") window.dispatchEvent(new Event(CANCEL_JOURNAL_EVENT));
  };
  const assertClear = (orderId: number) => {
    if (!whole(orderId)) fail(T.changed, "cancel_changed", "invalid");
    const a = read().find(a => a.orderId === orderId);
    if (a?.state === "pending") fail(T.blocked, "cancel_pending", "invalid");
    if (a?.state === "stopped") fail(T.already, "cancel_stopped", "invalid");
  };
  const update = (id: string, change: (a: CancelAttempt) => CancelAttempt) => {
    const rows = read(); const index = rows.findIndex(a => a.id === id);
    if (index === -1) fail(T.changed, "cancel_changed");
    rows[index] = change(rows[index]); write(rows); return rows[index];
  };
  return {
    key, read, assertClear,
    begin: (orderId: number, createdAt: number): CancelAttempt => {
      assertClear(orderId);
      if (!Number.isSafeInteger(createdAt) || createdAt < 0) fail(T.changed, "cancel_changed", "invalid");
      let rows = read().filter(a => a.orderId !== orderId);
      if (rows.length >= MAX_ATTEMPTS) rows = rows.filter(a => !a.acknowledged);
      if (rows.length >= MAX_ATTEMPTS) fail(T.full, "cancel_storage", "invalid");
      const a: CancelAttempt = { id: crypto.randomUUID(), orderId, createdAt, state: "pending", reply: null, acknowledged: false };
      write([...rows, a], true); return a;
    },
    finish: (id: string, state: Exclude<CancelAttempt["state"], "pending">, reply: WriteReply | null = null, settled?: "missing") => update(id, a => {
      if (a.state !== "pending" || (state === "stopped" ? !reply || !confirmedStop(reply, a.orderId) : reply !== null)) fail(T.changed, "cancel_changed");
      return { ...a, state, reply, ...(settled ? { settled } : {}) };
    }),
    // Kept as "refused" with the reason beside it, so that an older build can still read the list.
    // It is acknowledged at once, so no screen says that the exchange refused it.
    // A new stop of a trade that still waits is safe: the old one can only stop that same trade.
    settle: (id: string, settled: "waiting" | "ended") => update(id, a => {
      if (a.state !== "pending") fail(T.changed, "cancel_changed");
      return { ...a, state: "refused", settled, acknowledged: true };
    }),
    acknowledge: (id: string) => update(id, a => {
      if (a.state === "pending") fail(T.blocked, "cancel_pending");
      return { ...a, acknowledged: true };
    }),
  };
}

export async function withBrowserCancelLock<R>(key: string, action: () => Promise<R>, locks = globalThis.navigator?.locks): Promise<R> {
  if (!locks) return fail(T.noLocks, "cancel_coordination", "invalid");
  return locks.request(key, { mode: "exclusive", ifAvailable: true }, lock => {
    if (!lock) return fail(T.otherTab, "cancel_pending", "invalid");
    return action();
  });
}
