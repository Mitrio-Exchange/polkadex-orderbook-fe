/**
 * The chain connection has three states. The UI was rendering two.
 *
 * THE BUG THIS FIXES
 * Sentry, three occurrences, all iOS:
 *
 *   FATAL: Unable to initialize the API: No response received from RPC endpoint in 60s
 *
 * `NativeApiProvider` already handles this correctly. It catches the unowned
 * promise rejection and dispatches NATIVEAPI_CONNECT_ERROR, which leaves state as
 * `{ connected: false, connecting: false }`. The failure is known.
 *
 * The only place that state reached a user was the footer, which read:
 *
 *     {connected ? "Connected" : "Connecting"}
 *
 * A two-way branch over a three-way state. "We gave up after 60 seconds" and "we
 * are still trying" both fall into the same else, so the app told the user it was
 * CONNECTING when it had already stopped. That is worse than saying nothing: a
 * spinner asks for patience, and patience was not going to help.
 *
 * On a phone it was not even visible. The footer is only `fixed bottom-0` when
 * `!mobileView`, so on mobile it sits in normal flow at the end of the document
 * and a user on /trading never scrolls to it. Hence a report reading
 * "absolutely nothing working" rather than "it says it cannot connect".
 *
 * WHY A MODULE RATHER THAN A TERNARY
 * Because the bug WAS a ternary. The property that matters is that every state
 * maps to exactly one status and that no state falls through to a default, and
 * that is a property worth asserting in a test rather than re-deriving at each
 * call site. Import-free apart from the chain's name (`CHAIN`, brand.ts, itself
 * import-free), so it is testable without a renderer.
 *
 * PORTED TO MM 2026-08-14 from OFE, per UX learnings 4.5.
 *
 * MM's situation is not the same and is arguably worse. OFE at least had a
 * footer, wrong on two counts but present. **MM renders the chain connection
 * nowhere at all.** The reducer produces the identical
 * `{ connected: false, connecting: false }` on `NATIVEAPI_CONNECT_ERROR`, and no
 * component reads it. A user whose node is unreachable sees a normal-looking app
 * and finds out by pressing Buy.
 *
 * A NOTE ON THE 60 SECONDS
 * That timeout is @polkadot/api's own, not ours, and this module does not change
 * it. What it changes is that the minute is no longer silent, and that the state
 * after it is stated honestly.
 */
import { CHAIN } from "@/config/brand";

export type ApiConnectionStatus = "connected" | "connecting" | "unavailable";

export type ApiConnectionState = {
  connected?: boolean;
  connecting?: boolean;
};

/**
 * Reduce the provider's flags to one status.
 *
 * `connected` wins outright: if the API is live, nothing else matters. Otherwise
 * `connecting` distinguishes an attempt still in flight from one that has ended
 * without success, and that distinction is the entire point of this function.
 */
export const apiConnectionStatus = (
  state?: ApiConnectionState | null
): ApiConnectionStatus => {
  if (state?.connected) return "connected";
  if (state?.connecting) return "connecting";
  // Not connected and not trying. Either the 60s bootstrap failed or the socket
  // dropped. Both are "the chain is not reachable right now" to a user.
  return "unavailable";
};

/**
 * What to show the user.
 *
 * "No connection" rather than "Disconnected" or "Error": it describes the user's
 * situation instead of the client's internal state, and it does not imply they
 * did something. It is also deliberately not "Failed" - WsProvider keeps
 * retrying by itself and a session can recover without a reload, so
 * saying "failed" would overstate how final this is.
 */
export const apiConnectionLabel = (status: ApiConnectionStatus): string => {
  if (status === "connected") return "Connected";
  if (status === "connecting") return "Connecting";
  return "No connection";
};

/**
 * Severity, for whatever renders it.
 *
 * "connecting" is attention rather than danger because it is the normal state
 * for the first seconds of every page load. Reserving danger for the state that
 * actually needs a human keeps the signal meaningful.
 */
export const apiConnectionTone = (
  status: ApiConnectionStatus
): "success" | "attention" | "danger" => {
  if (status === "connected") return "success";
  if (status === "connecting") return "attention";
  return "danger";
};

/** Is the chain unreachable right now? The case the old UI could not express. */
export const isApiUnavailable = (state?: ApiConnectionState | null): boolean =>
  apiConnectionStatus(state) === "unavailable";


/**
 * Should the app interrupt the user about this?
 *
 * NO for "connecting". It is the normal state for the first seconds of every
 * page load, and a banner that appears on every visit is one people learn to
 * ignore - at which point it is not there for the visit that matters. The
 * screens already show their own loading states.
 *
 * YES for "unavailable", which is the state the old two-way branch could not
 * express and the only one where a person needs to do something (wait, or
 * check their network, or come back). Reserving the alarming treatment for the
 * state that needs a human is what keeps the treatment meaningful.
 */
export const shouldWarnAboutConnection = (
  state?: ApiConnectionState | null
): boolean => apiConnectionStatus(state) === "unavailable";

/**
 * What to tell them, in one sentence, about their situation rather than ours.
 *
 * Names the consequence, because "no connection" alone leaves a trader
 * wondering whether their resting orders are at risk. They are not: orders live
 * on the exchange, not in this browser tab.
 */
export const connectionWarning = (): string =>
  `No connection to the ${CHAIN.name} network. Prices may be stale and orders cannot be placed. Existing orders are unaffected and we are still retrying.`;
