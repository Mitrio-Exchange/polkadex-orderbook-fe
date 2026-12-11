// A successful read can remain in the query cache while its source is silent.
export const BALANCE_MAX_AGE_MS = 60_000;

export function balanceReadStale(isStale: boolean, updatedAt: number) {
  return isStale || updatedAt > Date.now();
}

export type BalanceReadState = "loading" | "failed" | "stale" | "ready";
