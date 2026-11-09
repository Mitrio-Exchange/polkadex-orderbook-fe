// All identifiers are public. A cursor never authorizes another send.
export type DepositHistory = { floorBlock: string; headBlock: string; headHash: string; nextBlock: string; nextHash: string };
export const DEPOSIT_HISTORY_PAGE = 16;
export const depositHash = (v: unknown): v is string => typeof v === "string" && /^0x[0-9a-f]{64}$/i.test(v);
export const depositInteger = (v: unknown, bits = 64): v is string => typeof v === "string" &&
  /^(0|[1-9][0-9]{0,38})$/.test(v) && BigInt(v) < 1n << BigInt(bits);
export const moreDepositHistory = (h?: DepositHistory) => !!h && BigInt(h.nextBlock) > BigInt(h.floorBlock);
export function parseDepositHistory(value: unknown, beforeBlock: string): DepositHistory | undefined {
  if (value === undefined) return undefined;
  const h = value as DepositHistory | null;
  if (!h || !depositInteger(beforeBlock) || !depositInteger(h.floorBlock) || !depositInteger(h.headBlock) || !depositInteger(h.nextBlock) ||
    !depositHash(h.headHash) || !depositHash(h.nextHash) || BigInt(h.floorBlock) < BigInt(beforeBlock) ||
    BigInt(h.nextBlock) < BigInt(h.floorBlock) || BigInt(h.headBlock) < BigInt(h.nextBlock)) throw Error("Invalid deposit history");
  return { floorBlock: h.floorBlock, headBlock: h.headBlock, headHash: h.headHash, nextBlock: h.nextBlock, nextHash: h.nextHash };
}
