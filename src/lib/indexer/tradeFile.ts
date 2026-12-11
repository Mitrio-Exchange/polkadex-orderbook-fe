import type { TradeSnapshotAnchor } from "@orderbook/core/utils/orderbookService/venue/chain";
import { historyHeight } from "@/lib/account/removalHistory";
import { MAX_REPLY_BYTES, TIMEOUT_MS_DEFAULT } from "./client";
import { verifyOutcomes, type VerifiedOutcomeWindow } from "./outcomes";
import type { IndexedTrade } from "./types";

export type SnapshotRead = {
  anchor?: TradeSnapshotAnchor;
  file?: Pick<VerifiedOutcomeWindow, "matchingBaseAmount" | "walletFills" | "orderEvidence">;
  pending?: "network" | "file";
  failed?: "network" | "file";
};
export type SnapshotReads = ReadonlyMap<string, SnapshotRead>;
export const snapshotKey = (ref: { snapshotId: string; blockNumber?: string }) => `${ref.snapshotId}/${ref.blockNumber ?? ""}`;

export function signedTrade(fill: IndexedTrade, reads?: SnapshotReads) {
  const read = reads?.get(snapshotKey(fill));
  if (fill.revoked || !read?.anchor || !hasTradeFile(read.anchor) || !read.file) return null;
  const baseAmount = read.file.matchingBaseAmount(fill);
  return baseAmount === null ? null : { anchor: read.anchor, baseAmount };
}

export function hasTradeFile(anchor: TradeSnapshotAnchor) {
  return anchor.status === "accepted" && !anchor.governance && !/^0x0{64}$/i.test(anchor.outcomesRoot);
}

export function sameFinalizedSnapshot(before: TradeSnapshotAnchor, after: TradeSnapshotAnchor) {
  if (after.governance || before.snapshotId !== after.snapshotId || before.blockNumber !== after.blockNumber ||
      before.outcomesRoot.toLowerCase() !== after.outcomesRoot.toLowerCase()) return false;
  const sameHead = after.finalizedHash.toLowerCase() === before.finalizedHash.toLowerCase();
  if (sameHead) return after.finalizedHeight === before.finalizedHeight && after.status === before.status;
  return BigInt(after.finalizedHeight) > BigInt(before.finalizedHeight);
}

async function fileBytes(response: Response) {
  if (!response.ok || !response.body) throw new Error("Archive file unavailable");
  if (Number(response.headers.get("content-length")) > MAX_REPLY_BYTES) {
    void response.body.cancel().catch(() => undefined);
    throw new Error("Archive file too large");
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_REPLY_BYTES) {
        void reader.cancel().catch(() => undefined);
        throw new Error("Archive file too large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function readTradeFile(anchor: TradeSnapshotAnchor, signal: AbortSignal) {
  if (!hasTradeFile(anchor) || !historyHeight(anchor.snapshotId) || !anchor.archiveUrl) throw new Error("Missing trade file");
  const url = new URL(anchor.archiveUrl);
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error("Invalid archive directory");
  }
  url.pathname = url.pathname.replace(/\/+$/, "") + `/snapshots/${anchor.snapshotId}/outcomes.scale`;
  const request = new AbortController();
  const abort = () => request.abort();
  signal.throwIfAborted();
  signal.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, TIMEOUT_MS_DEFAULT);
  try {
    const response = await fetch(url.href, {
      credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", signal: request.signal,
    });
    return verifyOutcomes(await fileBytes(response), anchor);
  } finally {
    abort();
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
}
