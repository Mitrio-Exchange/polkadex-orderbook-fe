import { TERMINAL } from "@/copy/terminal";
import { VenueError } from "@/venue/errors";
import { confirmedCancelRefusal, describeCancelError } from "./cancellable";

export function bulkCancelError(error: unknown): string {
  // A bulk request names no order. A missing order cannot establish its count.
  if (!(error instanceof VenueError) || !confirmedCancelRefusal(error) || error.kind === "no_such_order") {
    return TERMINAL.unchecked;
  }
  if (error.kind === "rejected" && (error.reason === "OrderNotFound" || error.reason === "NotOrderOwner")) {
    return TERMINAL.unchecked;
  }
  return describeCancelError(error);
}
