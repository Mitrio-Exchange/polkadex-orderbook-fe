import { SEND_TO_WALLET as S } from "@/copy/sendToWallet";
import { ss58 } from "@/venue/codec";
import { VenueError } from "@/venue/errors";
import type { WriteReply } from "@/venue/wire";
import { depositInteger } from "./depositHistory";
import { depositPallet } from "./depositIdentity";

export const WITHDRAWAL_REQUEST_EVENT = "venue-withdrawal-request";
export type WithdrawalAttempt = {
  main: string; nonce: number; asset: string; amount: string; ticker: string; decimals: number;
  state: "pending" | "requested" | "refused"; seq: number | null;
  /** Why a refused send was not about the amount: sends were closed, or its request number was old. */
  why?: "closed" | "number";
};

// A status alone cannot distinguish a refused send from an unreadable reply.
const refusalStatus = new Map<string, number>([
  ["bad_nonce", 409], ["bad_withdrawal", 409], ["bad_signature", 401], ["not_registered", 403],
  ["withdrawals_closed", 503], ["venue_stopped", 503], ["entry_budget_reached", 503], ["awaiting_recovery", 503],
]);
export function withdrawalRefused(error: unknown): boolean {
  if (!(error instanceof VenueError) || error.endpoint !== "POST /v1/withdrawals") return false;
  if (error.kind === "rejected") return error.status === 202 && !!error.reason?.trim();
  return error.reason === error.kind && refusalStatus.get(error.kind) === error.status;
}

const CLOSURES = ["withdrawals_closed", "venue_stopped", "entry_budget_reached", "awaiting_recovery"];
/** Only for an error that withdrawalRefused accepted. */
export function withdrawalWhy(error: unknown): WithdrawalAttempt["why"] {
  const { kind } = error as VenueError;
  return CLOSURES.includes(kind) ? "closed" : kind === "bad_nonce" ? "number" : undefined;
}

export function consistentWithdrawalReply(reply: WriteReply, asset: string, amount: string): boolean {
  if (!reply.logged || !Number.isSafeInteger(reply.seq) || reply.seq <= 0 || reply.rejected?.trim() === "") return false;
  if (!reply.outcome.length) return true;
  if (reply.outcome.length !== 1) return false;
  const [effect] = reply.outcome;
  if (reply.rejected !== null)
    return "rejected" in effect && effect.rejected === reply.rejected && effect.seq === reply.seq;
  return "withdrawal_recorded" in effect && effect.withdrawal_recorded.asset === asset &&
    effect.withdrawal_recorded.amount === amount;
}

function fail(reason: string, message: string): never {
  throw new VenueError({ kind: reason === "withdrawal_storage_after_send" ? "network" : "invalid", reason, message });
}

export function withdrawalRequests(config: { genesisHash: string; venueId: number; pallet: string }, address: string, store?: Storage) {
  const main = ss58(address);
  const key = JSON.stringify(["venue-withdrawal", 1, config.genesisHash.toLowerCase(), config.venueId, depositPallet(config.pallet), main]);
  const storage = () => store ?? globalThis.localStorage;
  const read = (): WithdrawalAttempt[] => {
    try {
      const text = storage().getItem(key);
      if (text === null) return [];
      const records = JSON.parse(text);
      if (records.scope !== key || !Array.isArray(records.attempts)) throw Error();
      let last = 0;
      return records.attempts.map((item: WithdrawalAttempt) => {
        const { nonce, asset, amount, ticker, decimals, state, seq, why } = item;
        if (item.main !== main || !Number.isSafeInteger(nonce) || nonce <= last ||
          !(asset === "native" || typeof asset === "string" && asset.startsWith("local:") && depositInteger(asset.slice(6), 128)) ||
          !depositInteger(amount, 128) || amount === "0" || typeof ticker !== "string" || !ticker.trim() ||
          !Number.isInteger(decimals) || decimals < 0 || decimals > 38 || !["pending", "requested", "refused"].includes(state) ||
          (state === "requested" ? seq === null || !Number.isSafeInteger(seq) || seq < 0 : seq !== null) ||
          (why !== undefined && state === "pending")) throw Error();
        // A later build may save more reasons. Without one it reads as a plain refusal, not as damage.
        const known = state === "refused" && (why === "closed" || why === "number");
        last = nonce;
        // Earlier clients saved zero as a confirmed request. Keep the send
        // blocked without writing to storage during a read.
        if (state === "requested" && seq === 0)
          return { main, nonce, asset, amount, ticker, decimals, state: "pending", seq: null };
        return { main, nonce, asset, amount, ticker, decimals, state, seq, ...(known ? { why } : {}) };
      });
    } catch { return fail("withdrawal_storage", S.readFailed); }
  };
  const write = (attempts: WithdrawalAttempt[], afterSend: boolean) => {
    try {
      const text = JSON.stringify({ scope: key, attempts });
      const target = storage();
      target.setItem(key, text);
      if (target.getItem(key) !== text) throw Error();
    } catch {
      return afterSend ? fail("withdrawal_storage_after_send", S.writeAfter) : fail("withdrawal_storage", S.writeBefore);
    }
    if (typeof window !== "undefined") window.dispatchEvent(new Event(WITHDRAWAL_REQUEST_EVENT));
  };
  /** `checked`: the unclear sends of this coin that the user looked up first. Any other one holds. */
  const available = (asset: string, amount: string, checked?: readonly number[]) => {
    const rows = read();
    if (checked && rows.some(a => a.asset === asset && a.state === "pending" && !checked.includes(a.nonce)))
      fail("withdrawal_changed", S.changed);
    if (rows.some(a => a.asset === asset && a.amount === amount && a.state === "pending"))
      fail("withdrawal_pending", S.pending);
    return rows;
  };
  return {
    key, read, available,
    /** Start again when the list cannot be read. The text is copied first, and stays if that fails. */
    reset() {
      let readable = true;
      try { read(); } catch { readable = false; }
      if (readable) fail("withdrawal_changed", S.changed);
      try {
        const text = storage().getItem(key);
        if (text !== null) {
          let copy = `${key}#damaged`;
          for (let n = 2; storage().getItem(copy) !== null && storage().getItem(copy) !== text; n++) copy = `${key}#damaged-${n}`;
          storage().setItem(copy, text);
          if (storage().getItem(copy) !== text) throw Error();
        }
      } catch { fail("withdrawal_storage", S.resetFailed); }
      write([], false);
    },
    begin(attempt: WithdrawalAttempt) {
      const rows = available(attempt.asset, attempt.amount);
      // Any send from another tab since the check took this number, so it stops here too.
      if (!Number.isSafeInteger(attempt.nonce) || attempt.nonce <= (rows.at(-1)?.nonce ?? 0))
        fail("withdrawal_changed", S.changed);
      write([...rows, attempt], false);
    },
    finish(nonce: number, state: "requested" | "refused" | "unsent", seq: number | null = null, why?: WithdrawalAttempt["why"]) {
      const rows = read();
      const index = rows.findIndex(a => a.nonce === nonce && a.state === "pending");
      if (index === -1) fail("withdrawal_storage_after_send", S.writeAfter);
      if (state === "unsent") rows.splice(index, 1);
      else rows[index] = { ...rows[index], state, seq, ...(why ? { why } : {}) };
      write(rows, state !== "unsent");
    },
  };
}
