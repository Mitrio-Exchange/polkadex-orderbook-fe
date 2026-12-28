/** How long until a block, in ms, or null when any part of it is unknown. A block that came is 0. */
export const blockWaitMs = (opensAt: bigint | null, now: bigint, blockTimeMs: number | null): number | null => {
  if (opensAt === null || blockTimeMs === null || !Number.isSafeInteger(blockTimeMs) || blockTimeMs <= 0) return null;
  const ms = opensAt > now ? (opensAt - now) * BigInt(blockTimeMs) : 0n;
  return ms <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(ms) : null;
};
