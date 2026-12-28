/**
 * Why the user cannot yet take their coins out on their own while the exchange
 * is stopped (the forced exit, venue ruling 82). Read by the venue service's
 * `exitStatus` (core/utils/orderbookService/venue/exitStatus.ts) for the exit
 * screen of sprint 19 (story D4); no screen shows these yet.
 *
 * One plain sentence per refusal the chain names (`EXIT_REFUSALS` in
 * src/venue/errors.ts, which keeps the venue's own sentence for Advanced and
 * details). Written for a ten-year-old: no "venue", "snapshot", "block",
 * "dispute window" or "governance". No time is said: the service passes the
 * block the way out opens at, and the exit page turns that into a time.
 */
import type { ExitRefusal } from "@/venue/errors";

import { TERMS, inSentence } from "./terms";

export const EXIT_STATUS = {
  /**
   * Keyed by the chain's own name for each refusal. ExitNotOpen covers a base
   * that is missing, disputed, revoked or a recovery record, so its sentence
   * says only that the way is shut; `recovered` is for a recovery record alone.
   */
  reason: {
    /* No record of a stop is not proof that the exchange works: it can be out of reach first. */
    NotHalted: `The network has not recorded that the exchange stopped. This way out opens only after that. If the exchange still works for you, use ${TERMS.sendToWallet}. If not, check here again later.`,
    ExitTooSoon: "The exchange has stopped. You can take your coins out after a set wait.",
    ExitNotOpen: "You cannot take your coins out this way right now.",
    DisputeWindowOpen: "The last records can still be checked. You can take your coins out after that.",
    DisputePending: "A safety check is under way. You cannot take your coins out until it ends.",
  } satisfies Record<ExitRefusal, string>,
  /** ExitNotOpen when the base is the recovery (governance) record: its sends are collected instead. */
  recovered: `The exchange's records were fixed. Now ${inSentence(TERMS.collect)} your coins in ${TERMS.history}.`,
  /** A refusal the chain named that this app does not know: said in words, never as its name. */
  unknown: "We do not know why your coins cannot come out yet.",
  /** The chain could not be read, or it has no exit yet: nothing is known about the way out. */
  unreadable: "We could not check if you can take your coins out. Try again soon.",
  open: "You can take your coins out now.",
} as const;
