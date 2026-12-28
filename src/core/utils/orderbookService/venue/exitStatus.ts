// Whether the forced exit is open, in plain words, for the exit screen of sprint 19 (story D4;
// venue ruling 82). The venue layer reads the chain (`exitRecord`, src/venue/chain.ts) and decides
// (`exitGate`, src/venue/exitGate.ts); this words the bar a beginner must know about through the
// copy deck and keeps the venue's own sentence (`exitRefusalText`) as `detail` for Advanced. No
// screen reads it yet. Import-free apart from the deck, the venue's words and types.
import { EXIT_STATUS } from "@/copy/exitStatus";
import { VenueError, exitRefusalText, type ExitRefusal } from "@/venue/errors";
import type { ExitGate, ExitRecord } from "@/venue/exitGate";

// open         the exit pays now, from the snapshot named
// closed       reason: why, in the deck's words, about `worded`, the bar it words; refusal: the
//              chain's name for the first of refusals, what exit is refused with now, and detail
//              its venue sentence; opensAt: the block the exit opens at when only time bars it,
//              else null (not known: the exchange runs, its base cannot be used, or a safety
//              check must end first)
// unavailable  the chain could not be read, or has no exit (a runtime from before ruling 82):
//              reason is the deck's sentence, kind the failure's kind; its own text is never shown
export type ExitStatus =
  | { state: "open"; snapshotId: number }
  | {
      state: "closed";
      reason: string;
      worded: string | null;
      refusal: string | null;
      refusals: string[];
      detail: string | null;
      opensAt: bigint | null;
      now: bigint;
      /** About how long until opensAt. Absent when the network does not show how long a block takes. */
      opensInMs?: number;
    }
  | { state: "unavailable"; reason: string; kind: string };

const known = (name: string): name is ExitRefusal => Object.prototype.hasOwnProperty.call(EXIT_STATUS.reason, name);
// The bars no wait clears: the base cannot be used, or a dispute must be resolved first.
const UNTIMED: readonly string[] = ["ExitNotOpen", "DisputePending"];

// Which bar to tell the user about. While only time bars the exit (opensAt known) it is the first,
// a wait. Otherwise a later bar that no wait clears outranks a wait the chain lists first: "after a
// set wait" would be untrue with a dispute or an unusable base behind it.
const barToWord = (gate: Extract<ExitGate, { state: "closed" }>, record: ExitRecord): string | null => {
  const first = gate.refusals[0] ?? null;
  if (!record.halted || gate.opensAt !== null) return first;
  return gate.refusals.find((name) => UNTIMED.includes(name)) ?? first;
};

const reasonFor = (name: string | null, record: ExitRecord): string => {
  if (name === null || !known(name)) return EXIT_STATUS.unknown;
  // ExitNotOpen covers a missing, disputed or revoked base as well; only a recovery record has
  // sends to collect in its place.
  if (name === "ExitNotOpen" && record.base?.governance === true) return EXIT_STATUS.recovered;
  return EXIT_STATUS.reason[name];
};

export const exitStatusOf = (gate: ExitGate, record: ExitRecord): ExitStatus => {
  if (gate.state === "open") return { state: "open", snapshotId: gate.snapshotId };
  const refusals: string[] = [...gate.refusals];
  const refusal = refusals[0] ?? null;
  const worded = barToWord(gate, record);
  return {
    state: "closed",
    // A refusal this app does not list is said as not known, never by its name.
    reason: reasonFor(worded, record),
    worded,
    refusal,
    refusals,
    detail: refusal === null ? null : exitRefusalText(refusal),
    opensAt: gate.opensAt,
    now: gate.now,
  };
};

// A failed read in the deck's words, keeping only the failure's kind (VenueError's, or "unknown").
export const exitUnavailable = (error: unknown): ExitStatus => ({
  state: "unavailable",
  reason: EXIT_STATUS.unreadable,
  kind: error instanceof VenueError ? error.kind : "unknown",
});
