import type { ApiPromise } from "@polkadot/api";
import type { EventRecord } from "@polkadot/types/interfaces";
import { historyHash, historyHeight, moreRemovalHistory, parseRemovalHistory, REMOVAL_HISTORY_PAGE,
  type RemovalHistory, type RemovalLookup } from "@/lib/account/removalHistory";
import { VenueError } from "@/venue/errors";
import { DEVICE_SETUP as T } from "@/copy/deviceSetup";
import { SetupRetry, setupFailureReason } from "@/lib/account/setupOutcome";
import type { Extrinsic } from "./chain";
import type { DispatchError } from "@polkadot/types/interfaces";
import type { Registry } from "@polkadot/types/types";
import { sameAccount } from "@/venue/codec";
export type SetupTransaction = RemovalLookup & { callHex: string; step: "register" | "add" };
export const parseSetupTransaction = (value: SetupTransaction): SetupTransaction => {
  if (!historyHash(value.hash) || !historyHeight(value.beforeBlock) ||
    !/^0x(?:[0-9a-f]{2}){2,4096}$/i.test(value.callHex) || !["register", "add"].includes(value.step)) return invalid();
  const history = parseRemovalHistory(value.history, value.beforeBlock);
  return { hash: value.hash, beforeBlock: value.beforeBlock, callHex: value.callHex, step: value.step,
    ...(history ? { history } : {}) };
};
const failureReason = (registry: Registry, error: DispatchError | undefined, pallet: string) => {
  try {
    if (error?.isModule) {
      const decoded = registry.findMetaError(error.asModule);
      return setupFailureReason(decoded.section, decoded.name, pallet);
    }
  } catch { /* A finalized failure remains definite when metadata cannot name it. */ }
  return "setup_rejected" as const;
};

// An in-block error can be retracted. Only finalization may unlock another attempt.
export const sendSetupTransaction = (signed: Extrinsic, pallet: string): Promise<void> => new Promise((resolve, reject) => {
  let unsubscribe: (() => void) | undefined;
  let done = false;
  const cleanup = (stop?: () => void) => {
    try { stop?.(); } catch { console.warn("Could not stop the setup status watch."); }
  };
  const finish = (error?: unknown) => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    cleanup(unsubscribe);
    if (error) reject(error); else resolve();
  };
  const timer = setTimeout(() => finish(new VenueError({ kind: "network", reason: "setup_pending", message: T.pending })), 45_000);
  try {
    signed.send((result) => {
      if (done || !result.status.isFinalized) return;
      const failure = result.dispatchError ?? result.events.find(({ event }) =>
        event.section === "system" && event.method === "ExtrinsicFailed")?.event.data[0] as DispatchError | undefined;
      finish(failure ? new SetupRetry(failureReason(signed.registry, failure, pallet)) : undefined);
    }).then((stop) => { if (done) cleanup(stop); else unsubscribe = stop; }, finish);
  } catch (error) { finish(error); }
});

export type SetupSearchResult = { receipt: "success" | "failed" | null; history: RemovalHistory; reason?: ConstructorParameters<typeof SetupRetry>[0] };
type ReceiptRequest = SetupTransaction & { main: string; pallet: string };
const invalid = (): never => { throw new VenueError({ kind: "network", reason: "setup_pending", message: T.pending }); };
const equalHash = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

// Each page walks finalized ancestry. Saved cursors are rechecked against the
// selected node's canonical hashes before resuming; this is not a light client.
export const readSetupReceipt = async (api: ApiPromise, finalizedHead: string, request: ReceiptRequest, signal?: AbortSignal): Promise<SetupSearchResult> => {
  try {
    signal?.throwIfAborted();
    parseSetupTransaction(request);
    if (!historyHash(finalizedHead) || !historyHash(request.hash) || !historyHeight(request.beforeBlock)) return invalid();
    const current = await api.rpc.chain.getHeader(finalizedHead);
    signal?.throwIfAborted();
    const headBlock = current.number.toString();
    if (!historyHeight(headBlock) || !equalHash(current.hash.toHex(), finalizedHead) || BigInt(headBlock) < BigInt(request.beforeBlock)) return invalid();
    const saved = parseRemovalHistory(request.history, request.beforeBlock);
    if (saved) {
      if (BigInt(saved.headBlock) > BigInt(headBlock)) return invalid();
      const anchor = await api.rpc.chain.getBlockHash(saved.headBlock);
      signal?.throwIfAborted();
      if (!equalHash(anchor.toHex(), saved.headHash)) return invalid();
      if (moreRemovalHistory(saved)) {
        const cursor = await api.rpc.chain.getBlockHash(saved.nextBlock);
        signal?.throwIfAborted();
        if (!equalHash(cursor.toHex(), saved.nextHash)) return invalid();
      } else if (saved.headBlock === headBlock) return { receipt: null, history: saved };
    }
    // After a completed range, scan just the new finalized interval. Missing a
    // receipt never means failure or permission to submit the request again.
    let history: RemovalHistory = saved && moreRemovalHistory(saved) ? saved : {
      floorBlock: saved?.headBlock ?? request.beforeBlock, headBlock, headHash: finalizedHead,
      nextBlock: headBlock, nextHash: finalizedHead,
    };
    for (let count = 0; count < REMOVAL_HISTORY_PAGE && moreRemovalHistory(history); count++) {
      signal?.throwIfAborted();
      const cursor = history.nextHash;
      const { block } = await api.rpc.chain.getBlock(cursor);
      signal?.throwIfAborted();
      const height = block.header.number.toString();
      if (height !== history.nextBlock || !equalHash(block.header.hash.toHex(), cursor)) return invalid();
      const matches = block.extrinsics.map((tx, index) => ({ hash: tx.hash.toHex(), index }))
        .filter((tx) => equalHash(tx.hash, request.hash));
      if (matches.length > 1) return invalid();
      const next = { ...history, nextBlock: (BigInt(height) - 1n).toString(), nextHash: block.header.parentHash.toHex() };
      if (!historyHash(next.nextHash)) return invalid();
      if (matches.length === 1) {
        const tx = block.extrinsics[matches[0].index];
        // The hash, signer and exact SCALE call were saved locally before sending.
        if (!tx.isSigned || !sameAccount(tx.signer.toString(), request.main) ||
          tx.method.toHex().toLowerCase() !== request.callHex.toLowerCase()) return invalid();
        if (request.step === "register" && (tx.method.section !== request.pallet.charAt(0).toLowerCase() + request.pallet.slice(1) ||
          tx.method.method !== "register" || tx.method.args.length !== 0)) return invalid();
        const at = await api.at(cursor);
        signal?.throwIfAborted();
        const events = await at.query.system.events() as unknown as Iterable<EventRecord>;
        signal?.throwIfAborted();
        const outcomes = Array.from(events).filter(({ phase, event }) => phase.isApplyExtrinsic &&
          phase.asApplyExtrinsic.toString() === String(matches[0].index) && event.section === "system" &&
          (event.method === "ExtrinsicSuccess" || event.method === "ExtrinsicFailed"));
        // Do not advance past a matching transaction whose outcome is unavailable.
        if (outcomes.length !== 1) return invalid();
        const failed = outcomes[0].event.method === "ExtrinsicFailed";
        return { receipt: failed ? "failed" : "success", history: next,
          ...(failed ? { reason: failureReason(at.registry, outcomes[0].event.data[0] as DispatchError, request.pallet) } : {}) };
      }
      history = next;
    }
    return { receipt: null, history };
  } catch (error) {
    signal?.throwIfAborted();
    if (error instanceof VenueError) throw error;
    return invalid();
  }
};
