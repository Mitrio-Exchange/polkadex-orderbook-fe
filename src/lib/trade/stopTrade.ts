import type { WriteReply } from "@/venue/wire";
import { WAITING_TRADES_MAX_AGE_MS, type WaitingTrades } from "./waitingTrades";

export const STOP_TRADE_TIMEOUT_MS = 15_000;
export type StopTradeResult = "stopped" | "unknown" | "missing" | "refused" | "unsent";

export const waitingTradeCurrent = (id: number, snapshot: WaitingTrades | undefined, now = Date.now()): boolean =>
  Number.isSafeInteger(id) && id > 0 && !!snapshot && Number.isSafeInteger(snapshot.seq) && snapshot.seq >= id &&
  Number.isFinite(snapshot.checkedAt) && now >= snapshot.checkedAt && now - snapshot.checkedAt < WAITING_TRADES_MAX_AGE_MS &&
  snapshot.rows.filter(row => row.id === id).length === 1;

/** apply_cancel returns exactly one Closed(Cancelled) effect for this order.
 * A logged request, an absent row, or a generic Closed is not that evidence.
 */
export const confirmedStop = (reply: WriteReply, id: number): boolean => {
  if (!Number.isSafeInteger(id) || id <= 0 || !Number.isSafeInteger(reply.seq) || reply.seq <= id ||
      !reply.logged || reply.rejected !== null || reply.outcome.length !== 1) return false;
  const effect = reply.outcome[0];
  return "closed" in effect && effect.closed === id && effect.reason === "Cancelled";
};
