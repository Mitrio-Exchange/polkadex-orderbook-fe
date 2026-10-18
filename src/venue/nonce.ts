// One nonce per main account, shared by orders, cancels and withdrawals (api.md §6).
import { VenueError } from "./errors";

export type NonceKeeper = ReturnType<typeof nonceKeeper>;

// api.md §6: GET /orders gives the last nonce used; the next is above it, and gaps are allowed.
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

// api.md §6: a 409 for a stale nonce never reached the log, so one retry with a fresh nonce is safe.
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
