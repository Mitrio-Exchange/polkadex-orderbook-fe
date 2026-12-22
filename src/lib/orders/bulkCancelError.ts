import { TERMINAL } from "@/copy/terminal";
import { confirmedCancelRefusal } from "./cancellable";
import { VenueError } from "@/venue/errors";

export function bulkCancelError(error: unknown): string {
  if (!(error instanceof VenueError) || !confirmedCancelRefusal(error)) {
    return TERMINAL.unchecked;
  }
  if (error.kind === "rate_limited") return TERMINAL.cancelBusy;
  return error.kind === "out_of_scope_market" || error.reason === "OutOfScopeMarket"
    ? TERMINAL.bulkScopeRefused
    : TERMINAL.bulkRefused;
}
