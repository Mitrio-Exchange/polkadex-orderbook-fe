import { FUNDS } from "@/copy/funds";
import { SHELL } from "@/copy/shell";
import { keyElsewhereMessage } from "@/lib/account/backup";
import { otherAccountMessage, tradingKeyMessage } from "@/lib/account/signingGate";
import type { VenueError, VenueErrorKind } from "@/venue/errors";

/** The app's own sentences a stream can fail with. Each already names what to do. */
const OWN = [tradingKeyMessage(), keyElsewhereMessage(), otherAccountMessage(), FUNDS.failedBalances];

/** The venue refused this device's key, so its setup is where to look. */
const NEEDS_DEVICE = new Set<VenueErrorKind>(["not_registered", "proxy_not_registered", "unregistered_proxy", "wrong_account", "scope_expired"]);

/**
 * What to say when a live stream fails for good, or one balance reading is bad.
 *
 * The venue's own words can name keys and endpoints, so for its refusals only the kind is read.
 */
export const streamNotice = (error: VenueError): string =>
  OWN.find((text) => text === error.message) ?? (NEEDS_DEVICE.has(error.kind) ? SHELL.updatesNeedDevice : SHELL.updatesStopped);
