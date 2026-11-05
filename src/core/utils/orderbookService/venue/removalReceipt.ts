import type { ApiPromise } from "@polkadot/api";
import type { EventRecord } from "@polkadot/types/interfaces";

export type RemovalLookup = { hash: string; beforeBlock: string };

// A bounded public lookup, anchored at the caller's finalized head. Absence
// from this recent window says nothing about whether the request was included.
export const readRemovalReceipt = async (api: ApiPromise, finalizedHead: string, request: RemovalLookup): Promise<"success" | "failed" | null> => {
  let cursor = finalizedHead;
  let previous: bigint | null = null;
  for (let count = 0; count < 32; count += 1) {
    const { block } = await api.rpc.chain.getBlock(cursor);
    const height = BigInt(block.header.number.toString());
    if (previous !== null && height !== previous - 1n) throw new Error("The finalized chain history is inconsistent.");
    if (height <= BigInt(request.beforeBlock)) return null;
    const matches = block.extrinsics.map((tx, index) => ({ hash: tx.hash.toHex(), index }))
      .filter((tx) => tx.hash.toLowerCase() === request.hash.toLowerCase());
    if (matches.length > 1) throw new Error("The finalized request is not unique.");
    if (matches.length === 1) {
      const at = await api.at(cursor);
      const events = await at.query.system.events() as unknown as Iterable<EventRecord>;
      const outcomes = Array.from(events).filter(({ phase, event }) => phase.isApplyExtrinsic &&
        phase.asApplyExtrinsic.toString() === String(matches[0].index) && event.section === "system" &&
        (event.method === "ExtrinsicSuccess" || event.method === "ExtrinsicFailed"));
      if (outcomes.length !== 1) return null;
      return outcomes[0].event.method === "ExtrinsicSuccess" ? "success" : "failed";
    }
    previous = height;
    cursor = block.header.parentHash.toHex();
  }
  return null;
};
