import { useProfile } from "@orderbook/core/providers/user/profile";

/**
 * Whether a wallet is attached, in one place.
 *
 * WHY A HOOK FOR ONE BOOLEAN
 * `!!selectedAddresses?.mainAddress` was written out at five call sites and
 * omitted at eight others, which is how five account-scoped lists on /activity
 * ended up spinning forever for a signed-out visitor. The account-scoped hooks
 * report `isLoading: !shouldFetch || ...`, so "cannot fetch" and "fetching" are
 * the same value to a caller - and the only thing that separates them is
 * knowing whether an account exists.
 *
 * Named for the question rather than the field so a call site cannot half-ask
 * it. The optional chain matters: `selectedAddresses` is undefined before the
 * profile provider resolves.
 */
export const useIsConnected = (): boolean => {
  const { selectedAddresses } = useProfile();
  return !!selectedAddresses?.mainAddress;
};
