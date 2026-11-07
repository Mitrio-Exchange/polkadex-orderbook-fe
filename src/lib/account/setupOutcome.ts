import { VenueError } from "@/venue/errors";
import { DEVICE_SETUP as T } from "@/copy/deviceSetup";

// A new review needs an exact finalized outcome, or proof that nothing was sent.
export class SetupRetry extends VenueError {
  constructor(reason: "too_many_keys" | "setup_deposit" | "setup_rejected" | "setup_incomplete" | "setup_not_sent") {
    super({ kind: "rejected", reason, message: T.errors[reason] });
  }
}

export const setupFailureReason = (section: string, name: string, pallet: string): ConstructorParameters<typeof SetupRetry>[0] => {
  if (section === pallet.charAt(0).toLowerCase() + pallet.slice(1)) {
    if (name === "TooManyProxies") return "too_many_keys";
    if (name === "DepositNotAvailable") return "setup_deposit";
  }
  return "setup_rejected";
};
