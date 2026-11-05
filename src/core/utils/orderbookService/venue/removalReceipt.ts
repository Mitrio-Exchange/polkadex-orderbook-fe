import type { ApiPromise } from "@polkadot/api";
import type { EventRecord } from "@polkadot/types/interfaces";
import { historyHash, historyHeight, moreRemovalHistory, parseRemovalHistory, REMOVAL_HISTORY_PAGE,
  type RemovalHistory, type RemovalLookup } from "@/lib/account/removalHistory";
import { VenueError } from "@/venue/errors";
import { DEVICE_REMOVAL as T } from "@/copy/deviceRemoval";
import { sameAccount } from "@/venue/codec";
import { palletKey } from "./chain";
export type { RemovalLookup } from "@/lib/account/removalHistory";

export type RemovalSearchResult = { receipt: "success" | "failed" | null; history: RemovalHistory };
type ReceiptRequest = RemovalLookup & { main: string; proxy: string; pallet: string };
const invalid = (): never => { throw new VenueError({ kind: "network", reason: "removal_history", message: T.historyFailed }); };
const equalHash = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

// Each page walks finalized ancestry. Saved cursors are rechecked against the
// selected node's canonical hashes before resuming; this is not a light client.
export const readRemovalReceipt = async (api: ApiPromise, finalizedHead: string, request: ReceiptRequest, signal?: AbortSignal): Promise<RemovalSearchResult> => {
  try {
    signal?.throwIfAborted();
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
        let matchesRemoval = false;
        try {
          matchesRemoval = tx.isSigned && sameAccount(tx.signer.toString(), request.main) &&
            tx.method.section === palletKey(request.pallet) && tx.method.method === "removeProxy" &&
            tx.method.args.length === 1 && sameAccount(tx.method.args[0].toString(), request.proxy);
        } catch { /* An unreadable call cannot prove the imported request's identity. */ }
        if (!matchesRemoval) throw new VenueError({ kind: "invalid", reason: "removal_receipt_mismatch", message: T.receiptMismatch });
        const at = await api.at(cursor);
        signal?.throwIfAborted();
        const events = await at.query.system.events() as unknown as Iterable<EventRecord>;
        signal?.throwIfAborted();
        const outcomes = Array.from(events).filter(({ phase, event }) => phase.isApplyExtrinsic &&
          phase.asApplyExtrinsic.toString() === String(matches[0].index) && event.section === "system" &&
          (event.method === "ExtrinsicSuccess" || event.method === "ExtrinsicFailed"));
        // Do not advance past a matching transaction whose outcome is unavailable.
        if (outcomes.length !== 1) return invalid();
        return { receipt: outcomes[0].event.method === "ExtrinsicSuccess" ? "success" : "failed", history: next };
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
