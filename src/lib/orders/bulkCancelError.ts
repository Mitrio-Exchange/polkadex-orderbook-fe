import { TERMINAL } from "@/copy/terminal";
import { definiteOrderFailure, VenueError } from "@/venue/errors";

export function bulkCancelError(error: unknown): string {
  if (!(error instanceof VenueError) || !definiteOrderFailure(error.kind) || error.status === null || error.status >= 500) {
    return TERMINAL.unchecked;
  }
  return error.kind === "out_of_scope_market" || error.reason === "OutOfScopeMarket"
    ? TERMINAL.bulkScopeRefused
    : TERMINAL.bulkRefused;
}
