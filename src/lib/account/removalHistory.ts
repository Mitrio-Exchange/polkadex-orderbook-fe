// Public search progress only. The cursor is the next unread finalized block.
export type RemovalHistory = {
  floorBlock: string; headBlock: string; headHash: string; nextBlock: string; nextHash: string;
};
export type RemovalLookup = { hash: string; beforeBlock: string; history?: RemovalHistory };
export const REMOVAL_HISTORY_PAGE = 16;
export const REMOVAL_SEARCH_PAGES = 16;
export const historyHeight = (value: unknown): value is string => typeof value === "string" &&
  /^(0|[1-9][0-9]{0,19})$/.test(value) && BigInt(value) < 2n ** 64n;
export const historyHash = (value: unknown): value is string => typeof value === "string" && /^0x[0-9a-f]{64}$/i.test(value);
export const moreRemovalHistory = (h: RemovalHistory | undefined): boolean => !!h && BigInt(h.nextBlock) > BigInt(h.floorBlock);

// Whitelist fields on load: a recovery record never imports signing material.
export const parseRemovalHistory = (value: unknown, beforeBlock: string): RemovalHistory | undefined => {
  if (value === undefined) return undefined;
  const h = value as RemovalHistory | null;
  if (!h || !historyHeight(beforeBlock) || !historyHeight(h.floorBlock) || !historyHeight(h.headBlock) ||
    !historyHeight(h.nextBlock) || !historyHash(h.headHash) || !historyHash(h.nextHash) ||
    BigInt(h.floorBlock) < BigInt(beforeBlock) || BigInt(h.nextBlock) < BigInt(h.floorBlock) ||
    BigInt(h.headBlock) < BigInt(h.nextBlock)) throw new Error("Invalid removal history cursor");
  return { floorBlock: h.floorBlock, headBlock: h.headBlock, headHash: h.headHash,
    nextBlock: h.nextBlock, nextHash: h.nextHash };
};
