import { sameAccount, ss58 } from "@/venue/codec";
import { DEPOSIT_RECOVERY as T } from "@/copy/depositRecovery";
import type { TransferOutcome } from "./transferProgress";
import { depositHash, depositInteger, parseDepositHistory, type DepositHistory } from "./depositHistory";

export const DEPOSIT_RECOVERY_EVENT = "venue-deposit-recovery";
export type DepositOutcome = Exclude<TransferOutcome, { state: "requested" | "refused" }>;
export type DepositIdentity = { hash: string; beforeBlock: string; beforeHash: string; assetId: string; units: string; decimals: number; ticker: string };
export type SavedDeposit = DepositIdentity & { version: 1; main: string; createdAt: number; outcome: DepositOutcome; history?: DepositHistory };
export type PreparedDeposit = DepositIdentity & { send: () => Promise<TransferOutcome> };
export type DepositObservation = { outcome: DepositOutcome; history?: DepositHistory };
export type DepositConfig = { genesisHash: string; venueId: number; pallet: string };
type Lock = <R>(key: string, action: () => Promise<R>) => Promise<R>;
const fail = (message: string): never => { throw Error(message); };
export const withDepositLock: Lock = async (key, action) => {
  if (!globalThis.navigator?.locks) return fail(T.noLocks);
  return navigator.locks.request(key, { mode: "exclusive", ifAvailable: true }, async lock => {
    if (!lock) return fail(T.otherTab);
    return action();
  });
};
const outcomeOf = (o: TransferOutcome, hash: string): DepositOutcome => {
  if (!o || !("hash" in o) || o.hash !== hash) return fail(T.readFailed);
  if (o.state === "unknown" || o.state === "failed") return { state: o.state, hash };
  if (o.state !== "finalized" || !depositHash(o.blockHash) || !depositInteger(o.ingressNonce) || o.ingressNonce === "0") return fail(T.readFailed);
  return { state: "finalized", hash, blockHash: o.blockHash, ingressNonce: o.ingressNonce };
};
const identityOf = (p: DepositIdentity): DepositIdentity => {
  const local = typeof p.assetId === "string" && p.assetId.startsWith("local:") ? p.assetId.slice(6) : null;
  if (!depositHash(p.hash) || !depositHash(p.beforeHash) || !depositInteger(p.beforeBlock) ||
    !(p.assetId === "native" || local !== null && depositInteger(local, 128)) ||
    !depositInteger(p.units, 128) || p.units === "0" || !Number.isInteger(p.decimals) || p.decimals < 0 || p.decimals > 38 ||
    typeof p.ticker !== "string" || !p.ticker.trim() || p.ticker.length > 64) return fail(T.readFailed);
  return { hash: p.hash, beforeBlock: p.beforeBlock, beforeHash: p.beforeHash, assetId: p.assetId, units: p.units, decimals: p.decimals, ticker: p.ticker };
};

// One unacknowledged deposit per wallet/chain/venue/pallet on this origin. No
// signed bytes, signing material, automatic replay or absence-based clearance.
export function createDepositRecovery(deps: { main: string; config: DepositConfig; storage?: Storage; lock?: Lock;
  lookup: (attempt: SavedDeposit, signal?: AbortSignal) => Promise<DepositObservation> }) {
  const { config } = deps;
  if (!depositHash(config.genesisHash) || !Number.isInteger(config.venueId) || config.venueId < 0 || config.venueId > 0xffffffff ||
    !/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(config.pallet)) return fail(T.readFailed);
  const pallet = config.pallet.charAt(0).toLowerCase() + config.pallet.slice(1);
  const key = `venue-deposit:v1:${config.genesisHash.toLowerCase()}:${config.venueId}:${pallet}:${ss58(deps.main)}`;
  const storage = () => deps.storage ?? globalThis.localStorage;
  const lock = <R>(action: () => Promise<R>) => (deps.lock ?? withDepositLock)(key, action);
  const notify = () => { if (typeof window !== "undefined") window.dispatchEvent(new Event(DEPOSIT_RECOVERY_EVENT)); };
  const read = (): SavedDeposit | null => {
    try {
      const text = storage().getItem(key); if (text === null) return null;
      if (text.length > 16_384) return fail(T.readFailed);
      const a = JSON.parse(text) as SavedDeposit;
      if (!a || a.version !== 1 || !sameAccount(a.main, deps.main) || !Number.isSafeInteger(a.createdAt) || a.createdAt < 0) return fail(T.readFailed);
      const history = parseDepositHistory(a.history, a.beforeBlock);
      return { ...identityOf(a), version: 1, main: a.main, createdAt: a.createdAt, outcome: outcomeOf(a.outcome, a.hash),
        ...(history ? { history } : {}) };
    } catch { return fail(T.readFailed); }
  };
  const write = (a: SavedDeposit, beforeSend = false): SavedDeposit => {
    try {
      const text = JSON.stringify(a); storage().setItem(key, text);
      if (storage().getItem(key) !== text) return fail(T.storage);
    } catch { return fail(beforeSend ? T.storage : T.storageAfter); }
    notify(); return a;
  };
  const expected = (hash: string) => { const a = read(); if (!a || a.hash !== hash) return fail(T.blocked); return a; };
  return {
    key, read,
    start: (prepare: () => Promise<PreparedDeposit>, canSend?: () => boolean): Promise<TransferOutcome> => lock(async () => {
      if (read()) return fail(T.blocked);
      const live = () => { if (canSend && !canSend()) return fail(T.changed); };
      live();
      // Fail before opening the wallet if storage is already unavailable.
      try {
        storage().setItem(`${key}:check`, "1");
        if (storage().getItem(`${key}:check`) !== "1") return fail(T.storage);
        storage().removeItem(`${key}:check`);
        if (storage().getItem(`${key}:check`) !== null) return fail(T.storage);
      } catch { return fail(T.storage); }
      const prepared = await prepare(); live();
      const identity = identityOf(prepared);
      if (read()) return fail(T.blocked);
      const unknown: DepositOutcome = { state: "unknown", hash: identity.hash };
      const a = write({ ...identity, version: 1, main: deps.main, createdAt: Date.now(), outcome: unknown }, true);
      // From this point any thrown error leaves the persisted request pending.
      try {
        const outcome = outcomeOf(await prepared.send(), a.hash);
        expected(a.hash); write({ ...a, outcome }); return outcome;
      } catch { return unknown; }
    }),
    check: (hash: string, signal?: AbortSignal): Promise<SavedDeposit> => lock(async () => {
      signal?.throwIfAborted(); const a = expected(hash);
      if (a.outcome.state !== "unknown") return a;
      const observed = await deps.lookup(a, signal); signal?.throwIfAborted(); expected(hash);
      const history = parseDepositHistory(observed.history, a.beforeBlock) ?? a.history;
      return write({ ...a, outcome: outcomeOf(observed.outcome, hash), ...(history ? { history } : {}) });
    }),
    acknowledge: (hash: string) => lock(async () => {
      if (expected(hash).outcome.state === "unknown") return fail(T.blocked);
      try { storage().removeItem(key); if (storage().getItem(key) !== null) return fail(T.storageAfter); }
      catch { return fail(T.storageAfter); }
      notify();
    }),
  };
}
