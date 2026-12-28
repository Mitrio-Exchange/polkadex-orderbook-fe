// What History can say about how complete it is (docs/RELEASE-BACKLOG.md B3, docs/UX.md coverage
// line), from the setting, the indexer's _metadata and the cached list's age. Structured states
// only: the words come from src/copy when History is rebuilt (sprint 7). Import-free.
import type { IndexerFailure, IndexerFailureKind, IndexerHealth, Result } from "./types";

// Finalised-only indexing trails the chain's head by a few blocks at all times; within this many the
// indexer counts as current.
export const CURRENT_WITHIN_BLOCKS = 5;

export type Coverage =
  // INDEXER_URL is empty: History shows the gateway's recent window and says so.
  | { kind: "noIndexer" }
  // INDEXER_URL is set but is not a usable address: a deployment fault, said as such.
  | { kind: "misconfigured" }
  // Nothing has been asked yet: show the cached rows as cached, never as current.
  | { kind: "checking"; cachedAsOf: number | null }
  // The indexer serves another chain: none of its rows are this user's history here.
  | { kind: "wrongChain" }
  // The indexer did not say which chain it serves (SubQuery's genesisHash is nullable): its rows
  // cannot be shown as this chain's history, and nothing is stored from it.
  | { kind: "chainUnverified" }
  | { kind: "upToDate"; asOf: number }
  // The indexer is more than CURRENT_WITHIN_BLOCKS behind the chain, or this browser has pages
  // still to fetch (morePages). blocksBehind is always the measured gap.
  | { kind: "catchingUp"; blocksBehind: number; morePages: boolean; asOf: number }
  | { kind: "unreachable"; cachedAsOf: number; reason: IndexerFailureKind }
  | { kind: "unreachableEmpty"; reason: IndexerFailureKind };

export type CoverageInput = {
  setting: "none" | "ready" | "invalid";
  expectedGenesis: string;
  health: Result<IndexerHealth> | null; // null: not asked yet
  list: { refreshedAt: number | null; complete: boolean; error: IndexerFailure | null } | null;
  currentWithin?: number;
};

export const blocksBehindTarget = (health: IndexerHealth): bigint => {
  const gap = BigInt(health.targetHeight) - BigInt(health.lastProcessedHeight);
  return gap > 0n ? gap : 0n;
};

/** Records may be missing: the indexer is further behind the chain than it always is. */
export const isBehind = (gap: bigint): boolean => gap > BigInt(CURRENT_WITHIN_BLOCKS);

export const coverageOf = (input: CoverageInput): Coverage => {
  if (input.setting === "none") return { kind: "noIndexer" };
  if (input.setting === "invalid") return { kind: "misconfigured" };
  const { health, list } = input;
  const cachedAsOf = list?.refreshedAt ?? null;

  if (health?.ok) {
    const genesis = health.value.genesisHash;
    if (genesis === null) return { kind: "chainUnverified" };
    if (genesis.toLowerCase() !== input.expectedGenesis.toLowerCase()) return { kind: "wrongChain" };
  }

  // A failed read of either is a failure, whatever the other said. An aborted read is not an answer.
  const failure = [health && !health.ok ? health.error : null, list?.error ?? null].find(
    (e): e is IndexerFailure => e !== null && e.kind !== "aborted"
  );
  if (failure) {
    return cachedAsOf === null
      ? { kind: "unreachableEmpty", reason: failure.kind }
      : { kind: "unreachable", cachedAsOf, reason: failure.kind };
  }

  if (!health?.ok || list === null || list.refreshedAt === null || list.error !== null) return { kind: "checking", cachedAsOf };

  const blocksBehind = Number(blocksBehindTarget(health.value));
  const within = input.currentWithin ?? CURRENT_WITHIN_BLOCKS;
  const lagging = blocksBehind > within;
  if (lagging || !list.complete) {
    // blocksBehind is the measured gap even when it is within tolerance and only pages remain.
    return { kind: "catchingUp", blocksBehind, morePages: !list.complete, asOf: list.refreshedAt };
  }
  return { kind: "upToDate", asOf: list.refreshedAt };
};
