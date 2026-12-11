/**
 * What a deposit's or a withdrawal's status means, as one plain kind a copy
 * deck can word (src/copy/transferStatus.ts). Story R1, sprint 10.
 *
 * WHY: THE RAW STATUS IS NOT A SENTENCE
 * The venue service writes a withdrawal's status as a word and the record's
 * reason after a colon (core/utils/orderbookService/venue/funds.ts):
 * "READY: fast lane, paid at once", "WAITING: slow lane opens at block 1240
 * (now 1100)", and since venue ruling 82 "DISPUTED: the slow lane waits for a
 * dispute on an earlier snapshot". History printed that text as it came. Lanes,
 * blocks and snapshots are not a beginner's words (docs/UX.md 6.1), so a status
 * is shown only through this kind.
 *
 * Only the word before the reason decides, as in claims.ts: a reason that
 * happens to contain another word ("WAITING: not READY yet") decides nothing.
 * Anything not listed, or not a string, is "unknown", which the deck says in
 * words. A status is never printed as it arrived.
 *
 * Import-free apart from a type: the withdrawal table is typed by the service's
 * `TransactionStatus`, so a new status word there fails the build until it is
 * given a kind here.
 */
import type { TransactionStatus } from "@/core/utils/orderbookService/types";

/** The word before the reason: "READY" of "READY: slow lane". */
type Word<S> = S extends `${infer W}: ${string}` ? W : S;
export type StatusWord = Word<TransactionStatus>;

export type TransferDirection = "deposit" | "withdrawal";

export type TransferStatusKind =
  /** A withdrawal paid to the wallet, by the verifiers or by hand. */
  | "collected"
  /** A withdrawal a lane would pay now. */
  | "ready"
  /** A withdrawal waiting for its lane to open. */
  | "notReady"
  /** A withdrawal the exchange holds until its snapshot is accepted. */
  | "requested"
  /** A withdrawal held by a dispute (ruling 82, or a dispute on its own snapshot). */
  | "held"
  /** A withdrawal whose snapshot governance revoked. */
  | "revoked"
  /** An unpaid withdrawal whose collection window closed. Its balance credit is unknown. */
  | "expired"
  /** A deposit the exchange has applied. */
  | "added"
  /** A deposit the network has and the exchange has not applied yet. */
  | "adding"
  /** Either direction: it did not go through. */
  | "failed"
  /** Anything else: said as not known, never as a value. */
  | "unknown";

const word = (status: unknown): string | null => {
  if (typeof status !== "string") return null;
  const first = status.trim().split(/[\s:]/)[0];
  return first ? first.toUpperCase() : null;
};

// Every word the service can write must be here (the type says so); INQUEUE is an older engine's.
const VENUE_WITHDRAWAL: Record<StatusWord, TransferStatusKind> = {
  CLAIMED: "collected",
  READY: "ready",
  WAITING: "notReady",
  // A request the core holds, and a leaf whose snapshot record is not read yet: both wait for a snapshot.
  PENDING: "requested",
  // The older engines' word for a withdrawal in a snapshot that is not claimable yet (claims.ts).
  CONFIRMED: "notReady",
  DISPUTED: "held",
  REVOKED: "revoked",
  EXPIRED: "expired",
  // Earlier clients emitted RETURNED from the same claimsClosed flag.
  RETURNED: "expired",
  FAILED: "failed",
};
const WITHDRAWAL: Record<string, TransferStatusKind> = { ...VENUE_WITHDRAWAL, INQUEUE: "requested" };

const DEPOSIT: Record<string, TransferStatusKind> = {
  CONFIRMED: "added",
  PENDING: "adding",
  FAILED: "failed",
};

export const transferStatusKind = (status: unknown, direction: TransferDirection): TransferStatusKind => {
  const w = word(status);
  if (w === null) return "unknown";
  const table = direction === "deposit" ? DEPOSIT : WITHDRAWAL;
  return Object.prototype.hasOwnProperty.call(table, w) ? table[w] : "unknown";
};

/** Every kind, so a deck and its test can be checked against the whole list. */
export const TRANSFER_STATUS_KINDS: readonly TransferStatusKind[] = [
  "collected",
  "ready",
  "notReady",
  "requested",
  "held",
  "revoked",
  "expired",
  "added",
  "adding",
  "failed",
  "unknown",
];
