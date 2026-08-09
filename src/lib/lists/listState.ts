/**
 * Decide what a list should render.
 *
 * WHY THIS EXISTS (rule 3)
 * A failed read and an empty result are the same VALUE. Every list hook in the
 * data layer uses `initialData: []`, so when a query fails the component still
 * receives an array of length zero. Rendering that as "No open orders" tells a
 * user with two resting orders that they have none - which is exactly what OFE
 * did, and it cost a day of debugging in the wrong place because the UI was
 * confidently wrong rather than visibly broken.
 *
 * THE ORDER OF THE CHECKS IS THE WHOLE POINT. Failure is tested BEFORE
 * emptiness. Reverse them and the bug returns in full, silently, because a
 * failed query genuinely does have zero items.
 *
 * Emptiness is a claim about the world. Only make it when the read succeeded.
 *
 * Import-free so it is trivially testable without React or a query client.
 */

export type ListState =
  | "loading"
  | "failed"
  | "empty"
  | "ready"
  /**
   * The list cannot exist yet, because the thing it belongs to does not.
   *
   * Added after a screenshot showed Open Orders spinning forever on a
   * disconnected trade screen. `useOpenOrders` reports
   * `isLoading: !shouldFetchOpenOrders || ...`, so with no account it is
   * permanently loading - and the UI dutifully waited for a list that was never
   * going to arrive.
   *
   * "Not applicable" is not "loading". A spinner promises something is coming.
   */
  | "disconnected";

export type ListStateInput = {
  isLoading: boolean;
  isError: boolean;
  count: number;
  /**
   * Optional so the six existing call sites keep their exact behaviour.
   * Passing `false` is what turns an eternal spinner into an answer.
   */
  isConnected?: boolean;
};

export const resolveListState = ({
  isLoading,
  isError,
  count,
  isConnected,
}: ListStateInput): ListState => {
  // FIRST, before loading. A disconnected user is not waiting - there is
  // nothing on its way. Checking this after `isLoading` would keep the spinner,
  // because hooks that cannot fetch report themselves as perpetually loading.
  if (isConnected === false) return "disconnected";

  // Loading first: a query that is still in flight has neither succeeded nor
  // failed, and showing an error mid-refetch makes a working app look broken.
  if (isLoading) return "loading";

  // FAILURE BEFORE EMPTINESS. Not negotiable - see the header.
  if (isError) return "failed";

  // Defensive against a negative or NaN count rather than trusting the caller:
  // `count` usually comes from `something?.length` and an upstream `undefined`
  // would make `NaN > 0` false, which lands on "empty" - the wrong answer for
  // the wrong reason.
  if (!Number.isFinite(count) || count <= 0) return "empty";

  return "ready";
};

/**
 * Copy for the non-ready states.
 *
 * Kept beside the rule so the wording cannot drift back to something that
 * blames the user or hides the failure. "Could not load" is deliberately not
 * "No results": the first is honest about uncertainty, the second is a claim.
 */
export const listStateMessage = (
  state: ListState,
  emptyText: string
): string | null => {
  switch (state) {
    case "disconnected":
      // Not an error and not an emptiness claim - a precondition, stated.
      return "Connect a wallet to see this.";
    case "failed":
      return "Could not load. Check your connection and try again.";
    case "empty":
      return emptyText;
    default:
      return null;
  }
};
