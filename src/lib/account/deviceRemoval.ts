import type { Signer } from "@polkadot/types/types";
import { sameAccount, ss58 } from "@/venue/codec";
import { VenueError } from "@/venue/errors";
import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";
import type { RemovalFeeQuote } from "./removalFee";
import { parseRemovalHistory, type RemovalHistory, type RemovalLookup } from "./removalHistory";
import { assertRecoveryContext, encodeRemovalRecovery, parseRemovalRecovery, type RecoveryConfig } from "./removalRecoveryFile";

export const DEVICE_REMOVAL_EVENT = "venue-device-removal";
export type RemovalReceipt = "finalized" | "failed" | "unknown";
export type RemovalWallet = { address: string; signer?: Signer };
export type DeviceLink = { linked: boolean; block: string; receipt?: "success" | "failed" | null; history?: RemovalHistory };
export type RemovalAttempt = {
  version: 1; main: string; proxy: string; hash: string; createdAt: number;
  beforeBlock: string; observedBlock: string | null; state: "pending" | "confirmed" | "failed" | "linked";
  history?: RemovalHistory;
};
type Lock = <R>(key: string, action: () => Promise<R>) => Promise<R>;
// Only the controller knows when preparation stopped before delivery.
class RemovalRefusal extends VenueError {
  constructor(readonly remedy: string) {
    super({ kind: "invalid", message: remedy });
  }
}
const fail = (message: string): never => { throw new RemovalRefusal(message); };

export const describeRemovalCheckError = (error: unknown, chosenNode: boolean) => {
  if (error instanceof RemovalRefusal) return error.remedy;
  if (error instanceof VenueError) {
    const { kind, reason, message } = error;
    if (kind === "network" && reason === "removal_history" && message === T.historyFailed) return T.historyFailed;
    if (kind === "invalid" && reason === "removal_receipt_mismatch" && message === T.receiptMismatch) return T.receiptMismatch;
    if (kind === "config" && reason === "removal_node_identity" && message === T.nodeNetwork) return T.nodeNetwork;
    if (chosenNode && kind === "network" && reason === null && message === T.nodeTimeout) return T.nodeTimeout;
  }
  return chosenNode ? T.nodeFailed : T.checkFailed;
};

export const describeRemovalFileError = (error: unknown, stage: "read" | "store") => {
  if (stage === "store" && error instanceof RemovalRefusal) return error.remedy;
  if (error instanceof VenueError && error.kind === "invalid") {
    if (error.reason === "removal_recovery_file") {
      const remedy = [T.fileInvalid, T.fileTooLarge, T.fileWallet, T.fileNetwork].find(text => text === error.message);
      if (remedy) return remedy;
    }
    if (stage === "read" && error.reason === null) {
      if (error.message === T.fileTooLarge) return T.fileTooLarge;
      if (error.message === T.fileNetwork) return T.fileNetwork;
    }
  }
  return stage === "read" ? T.fileReadFailed : T.fileStoreFailed;
};

const checkedFeeMessage = (error: unknown) => {
  if (!(error instanceof VenueError) || error.kind !== "invalid" || error.reason !== "removal_fee_review") return;
  return [T.feeFailed, T.feeMismatch, T.feeChanged, T.feeExpired].find(text => text === error.message);
};

export const describeRemovalFeeError = (error: unknown) => checkedFeeMessage(error) ?? T.feeFailed;

export const describeRemovalRequestError = (error: unknown) => {
  if (error instanceof RemovalRefusal) return error.remedy;
  // The wallet hook rejects a missing selection before calling the controller.
  if (error instanceof Error && error.constructor === Error && error.message === T.wrongWallet) return T.wrongWallet;
  return checkedFeeMessage(error) ?? T.pending;
};

const height = (s: unknown): s is string => typeof s === "string" && /^(0|[1-9][0-9]*)$/.test(s) && BigInt(s) < 2n ** 64n;
const validHash = (s: unknown): s is string => typeof s === "string" && /^0x[0-9a-f]{64}$/i.test(s);

export const withRemovalLock: Lock = async (key, action) => {
  if (!globalThis.navigator?.locks) return fail(T.noLocks);
  return navigator.locks.request(key, { mode: "exclusive", ifAvailable: true }, async (lock) => {
    if (!lock) return fail(T.otherTab);
    return action();
  });
};

// One outstanding removal per wallet on this chain and venue. Only public
// identifiers are persisted; neither signing material nor an automatic retry.
export const createDeviceRemoval = (deps: {
  main: string; config: RecoveryConfig; storage?: Storage; lock?: Lock;
  read: (proxy: string, request?: RemovalLookup, signal?: AbortSignal) => Promise<DeviceLink>;
  prepare: (proxy: string, wallet: RemovalWallet, review: RemovalFeeQuote) => Promise<{ hash: string; send: () => Promise<RemovalReceipt> }>;
}) => {
  const key = `venue-device-removal:v1:${deps.config.genesisHash.toLowerCase()}:${deps.config.venueId}:${ss58(deps.main)}`;
  const storage = () => deps.storage ?? globalThis.localStorage;
  const lock = <R>(action: () => Promise<R>) => (deps.lock ?? withRemovalLock)(key, action);
  const notify = () => { if (typeof window !== "undefined") window.dispatchEvent(new Event(DEVICE_REMOVAL_EVENT)); };
  const read = (): RemovalAttempt | null => {
    try {
      const text = storage().getItem(key);
      if (text === null) return null;
      const a = JSON.parse(text) as RemovalAttempt;
      if (a.version !== 1 || !sameAccount(a.main, deps.main) || !ss58(a.proxy) || !validHash(a.hash) ||
        !Number.isSafeInteger(a.createdAt) || a.createdAt < 0 || !height(a.beforeBlock) ||
        !["pending", "confirmed", "failed", "linked"].includes(a.state) ||
        (["confirmed", "linked"].includes(a.state) ? !height(a.observedBlock) || BigInt(a.observedBlock) <= BigInt(a.beforeBlock) : a.observedBlock !== null)) {
        return fail(T.readFailed);
      }
      const history = parseRemovalHistory(a.history, a.beforeBlock);
      return { version: 1, main: a.main, proxy: a.proxy, hash: a.hash, createdAt: a.createdAt,
        beforeBlock: a.beforeBlock, observedBlock: a.observedBlock, state: a.state, ...(history ? { history } : {}) };
    } catch { return fail(T.readFailed); }
  };
  const write = (attempt: RemovalAttempt, beforeSend = false): RemovalAttempt => {
    try {
      const encoded = JSON.stringify(attempt);
      storage().setItem(key, encoded);
      if (storage().getItem(key) !== encoded) return fail(T.storage);
    } catch { return fail(beforeSend ? T.storage : T.storageAfter); }
    notify();
    return attempt;
  };
  const expected = (hash: string) => {
    const a = read();
    if (!a || a.hash !== hash) return fail(T.blocked);
    return a;
  };
  const check = async (hash: string, signal?: AbortSignal): Promise<RemovalAttempt> => {
    signal?.throwIfAborted();
    const attempt = expected(hash);
    if (attempt.state !== "pending") return attempt;
    const observation = await deps.read(attempt.proxy, { hash: attempt.hash, beforeBlock: attempt.beforeBlock,
      ...(attempt.history ? { history: attempt.history } : {}) }, signal);
    signal?.throwIfAborted();
    if (!height(observation.block) || BigInt(observation.block) < BigInt(attempt.beforeBlock)) return fail(T.stale);
    const history = parseRemovalHistory(observation.history, attempt.beforeBlock);
    if (history && BigInt(history.headBlock) > BigInt(observation.block)) return fail(T.stale);
    // Every write, including progress, still belongs to this locked request.
    expected(hash);
    const next = history ? { ...attempt, history } : attempt;
    if (observation.receipt === "failed") return write({ ...next, state: "failed" });
    if (observation.receipt !== "success") return JSON.stringify(next) === JSON.stringify(attempt) ? attempt : write(next);
    if (typeof observation.linked !== "boolean" || BigInt(observation.block) <= BigInt(attempt.beforeBlock)) return fail(T.stale);
    // Ensure another local operation has not replaced the record during the read.
    expected(hash);
    return write({ ...next, state: observation.linked ? "linked" : "confirmed", observedBlock: observation.block });
  };
  return {
    read,
    exportFile: (hash: string) => encodeRemovalRecovery(expected(hash), deps.config),
    restore: (text: string): Promise<RemovalAttempt> => lock(async () => {
      const file = parseRemovalRecovery(text);
      assertRecoveryContext(file, deps.main, deps.config);
      if (read()) return fail(T.fileConflict);
      // Import only public identity. Results and search coverage must be read anew.
      try {
        return write({ version: 1, main: deps.main, proxy: file.proxy, hash: file.hash,
          beforeBlock: file.beforeBlock, createdAt: file.createdAt, observedBlock: null, state: "pending" });
      } catch { return fail(T.fileStoreFailed); }
    }),
    start: (proxy: string, wallet: RemovalWallet, review: RemovalFeeQuote): Promise<RemovalAttempt> => {
      // Capture what was reviewed before waiting for a lock or chain read.
      const approved = review && { ...review };
      const selected = wallet && { address: wallet.address, signer: wallet.signer };
      return lock(async () => {
        if (read()) return fail(T.blocked);
        if (!selected?.signer || !sameAccount(selected.address, deps.main)) return fail(T.wrongWallet);
        ss58(proxy);
        const before = await deps.read(proxy);
        if (before.linked !== true || !height(before.block)) return fail(T.alreadyGone);
        let prepared: Awaited<ReturnType<typeof deps.prepare>>;
        try { prepared = await deps.prepare(proxy, selected, approved); } catch (error) {
          if (error instanceof VenueError && error.reason === "removal_fee_review") throw error;
          return fail(T.notSent);
        }
        if (!validHash(prepared.hash)) return fail(T.notSent);
        const attempt = write({ version: 1, main: deps.main, proxy, hash: prepared.hash, createdAt: Date.now(),
          beforeBlock: before.block, observedBlock: null, state: "pending" }, true);
        let receipt: RemovalReceipt = "unknown";
        try { receipt = await prepared.send(); } catch { /* Delivery remains unknown; the record stays pending. */ }
        if (receipt === "failed") return write({ ...attempt, state: "failed" });
        // Even a finalized receipt must be followed by a finalized absence read.
        try { return await check(attempt.hash); } catch { return expected(attempt.hash); }
      });
    },
    check: (hash: string, signal?: AbortSignal) => lock(() => check(hash, signal)),
    acknowledge: (hash: string) => lock(async () => {
      if (expected(hash).state === "pending") return fail(T.blocked);
      try { storage().removeItem(key); if (storage().getItem(key) !== null) return fail(T.storageAfter); }
      catch { return fail(T.storageAfter); }
      notify();
    }),
  };
};
