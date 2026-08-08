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

export type ListState = "loading" | "failed" | "empty" | "ready";

export type ListStateInput = {
  isLoading: boolean;
  isError: boolean;
  count: number;
};

export const resolveListState = ({
  isLoading,
  isError,
  count,
}: ListStateInput): ListState => {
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
    case "failed":
      return "Could not load. Check your connection and try again.";
    case "empty":
      return emptyText;
    default:
      return null;
  }
};
