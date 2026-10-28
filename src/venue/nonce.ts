// Two nonces per main account (api.md §6, pallet spec §18.14 ruling 73): the trading counter of the
// orders, cancels and bulk cancels its trading keys sign, and the withdrawal counter of the
// withdrawal requests its wallet signs, so a trading key can never block a withdrawal.
import { VenueError } from "./errors";

export type NonceKeeper = ReturnType<typeof nonceKeeper>;

// api.md §6: GET /orders gives the last nonce a counter used; the next is above it, and gaps are allowed.
export const nonceKeeper = (fetchLastUsed: () => Promise<number>) => {
  let last: number | null = null;
  let pending: Promise<number> | null = null;
  return {
    next: async (): Promise<number> => {
      if (last === null) {
        pending ??= fetchLastUsed().finally(() => {
          pending = null;
        });
        const used = await pending;
        last = Math.max(last ?? 0, used);
      }
      last += 1;
      return last;
    },
    // A read that carries the account's nonce saves the next fetch; it never lowers what was issued.
    observe: (used: number): void => {
      last = Math.max(last ?? used, used);
    },
    forget: (): void => {
      last = null;
    },
  };
};

// api.md §6: GET /v1/orders reports both counters, each the last nonce its space used.
export type NonceCounters = { nonce: number; withdrawal_nonce: number };

export type NonceKeepers = ReturnType<typeof nonceKeepers>;

// Ruling 73: one keeper per counter, both fed by each GET /v1/orders read, one read at a time; trading
// requests take `trading`, withdrawal requests `withdrawal`, and withNonce retries each on its own.
export const nonceKeepers = (fetchCounters: () => Promise<NonceCounters>) => {
  let pending: Promise<NonceCounters> | null = null;
  const read = (): Promise<NonceCounters> =>
    (pending ??= fetchCounters()
      .then((counters) => {
        observe(counters);
        return counters;
      })
      .finally(() => {
        pending = null;
      }));
  const trading = nonceKeeper(async () => (await read()).nonce);
  const withdrawal = nonceKeeper(async () => (await read()).withdrawal_nonce);
  // A GET /v1/orders read carries both; neither keeper goes below what it issued.
  const observe = (counters: NonceCounters): void => {
    trading.observe(counters.nonce);
    withdrawal.observe(counters.withdrawal_nonce);
  };
  return { trading, withdrawal, observe };
};

// api.md §6: a 409 for a stale nonce never reached the log, so one retry with a fresh nonce is safe.
// The keeper is the request's own counter, so a retry re-reads that counter only.
export const withNonce = async <T>(
  keeper: NonceKeeper,
  attempt: (nonce: number) => Promise<T>
): Promise<T> => {
  try {
    return await attempt(await keeper.next());
  } catch (error) {
    if (!(error instanceof VenueError) || error.kind !== "bad_nonce") throw error;
    keeper.forget();
    return attempt(await keeper.next());
  }
};
