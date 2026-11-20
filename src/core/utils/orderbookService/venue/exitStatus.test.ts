import { describe, expect, it } from "vitest";

import { copyProblems } from "@/copy/check";
import { EXIT_STATUS } from "@/copy/exitStatus";
import { EXIT_REFUSALS, VenueError, type ExitRefusal } from "@/venue/errors";
import { exitGate, type ExitRecord } from "@/venue/exitGate";

import { exitStatusOf, exitUnavailable } from "./exitStatus";

/*
 * Sprint 10 (story R1): the forced exit's state for sprint 19's screen. The venue
 * layer decides (exitGate); this says in plain words the bar the user must know
 * about and keeps the venue's own sentence beside it for Advanced and details.
 */
const NAMES = Object.keys(EXIT_REFUSALS) as ExitRefusal[];
type Base = NonNullable<ExitRecord["base"]>;
const base = (o: Partial<Base> = {}): Base => ({ snapshotId: 7, governance: false, status: "accepted", slowLaneOpensAt: 80n, ...o });

const record = (o: Partial<ExitRecord> = {}): ExitRecord => ({
  halted: true,
  haltedSince: 50n,
  exitDelay: 5n,
  base: base(),
  openDisputes: 0,
  now: 90n,
  ...o,
});
// The status of a record, through the venue layer's own gate.
const statusOf = (r: ExitRecord) => exitStatusOf(exitGate(r), r);

describe("exitStatusOf", () => {
  it.each(NAMES)("words %s alone and keeps the venue's sentence as the detail", (name) => {
    const r = record({ halted: name !== "NotHalted" });
    const status = exitStatusOf({ state: "closed", refusals: [name], opensAt: null, now: 1n }, r);
    expect(status).toEqual({
      state: "closed",
      reason: EXIT_STATUS.reason[name],
      worded: name,
      refusal: name,
      refusals: [name],
      detail: EXIT_REFUSALS[name],
      opensAt: null,
      now: 1n,
    });
    expect(EXIT_STATUS.reason[name]).not.toBe(EXIT_REFUSALS[name]);
  });

  it("words the first bar while only time bars the exit", () => {
    const s = statusOf(record({ now: 52n }));
    expect(s).toMatchObject({
      reason: EXIT_STATUS.reason.ExitTooSoon,
      worded: "ExitTooSoon",
      refusal: "ExitTooSoon",
      refusals: ["ExitTooSoon", "DisputeWindowOpen"],
      opensAt: 80n,
      now: 52n,
    });
  });

  /*
   * Review of sprint 10: with a bar no wait clears behind a wait, the first bar's
   * "after a set wait" was untrue while opensAt was null.
   */
  it("words a dispute, not the wait, when a dispute stands behind the delay", () => {
    const s = statusOf(record({ now: 52n, openDisputes: 1 }));
    expect(s).toMatchObject({
      refusals: ["ExitTooSoon", "DisputeWindowOpen", "DisputePending"],
      refusal: "ExitTooSoon",
      detail: EXIT_REFUSALS.ExitTooSoon,
      worded: "DisputePending",
      reason: EXIT_STATUS.reason.DisputePending,
      opensAt: null,
    });
  });

  it("words an unusable base, not the wait, when it stands behind the delay", () => {
    const s = statusOf(record({ now: 52n, base: base({ status: "revoked" }) }));
    expect(s).toMatchObject({
      refusals: ["ExitTooSoon", "ExitNotOpen"],
      refusal: "ExitTooSoon",
      worded: "ExitNotOpen",
      reason: EXIT_STATUS.reason.ExitNotOpen,
      opensAt: null,
    });
  });

  it("words a dispute, not the dispute window, when both stand", () => {
    const s = statusOf(record({ now: 60n, openDisputes: 2 }));
    expect(s).toMatchObject({
      refusals: ["DisputeWindowOpen", "DisputePending"],
      refusal: "DisputeWindowOpen",
      worded: "DisputePending",
      reason: EXIT_STATUS.reason.DisputePending,
      opensAt: null,
    });
    // Twin: the window alone is worded as the window, with the block it ends at.
    expect(statusOf(record({ now: 60n }))).toMatchObject({ worded: "DisputeWindowOpen", reason: EXIT_STATUS.reason.DisputeWindowOpen, opensAt: 80n });
  });

  /*
   * Review of sprint 10: ExitNotOpen is a missing, disputed or revoked base as
   * well as a recovery record; only the last has sends to collect instead.
   */
  it("says to collect in History only when the base is the recovery record", () => {
    expect(statusOf(record({ base: base({ governance: true }) }))).toMatchObject({ worded: "ExitNotOpen", reason: EXIT_STATUS.recovered });
    for (const r of [record({ base: null }), record({ base: base({ status: "disputed" }) }), record({ base: base({ status: "revoked" }) })]) {
      expect(statusOf(r)).toMatchObject({ worded: "ExitNotOpen", reason: EXIT_STATUS.reason.ExitNotOpen });
    }
    expect(EXIT_STATUS.reason.ExitNotOpen).not.toMatch(/collect|History/i);
  });

  it("says each other state the venue layer reaches", () => {
    expect(statusOf(record({ halted: false, haltedSince: null }))).toMatchObject({ reason: EXIT_STATUS.reason.NotHalted, opensAt: null });
    expect(statusOf(record({ openDisputes: 2 }))).toMatchObject({ reason: EXIT_STATUS.reason.DisputePending, opensAt: null });
    // Positive twin: the same record with nothing barring it is open.
    expect(statusOf(record())).toEqual({ state: "open", snapshotId: 7 });
  });

  it("says an unknown refusal as not known, never by its name", () => {
    const status = exitStatusOf({ state: "closed", refusals: ["SomethingNew" as ExitRefusal], opensAt: null, now: 1n }, record());
    expect(status).toMatchObject({ reason: EXIT_STATUS.unknown, refusal: "SomethingNew" });
    if (status.state !== "closed") throw new Error("expected closed");
    expect(status.reason).not.toContain("SomethingNew");
    // The venue's sentence for it names it, for details only.
    expect(status.detail).toBe("The chain refused it: SomethingNew.");
  });

  it("says not known when the chain gave no refusal at all", () => {
    expect(exitStatusOf({ state: "closed", refusals: [], opensAt: null, now: 1n }, record())).toMatchObject({
      reason: EXIT_STATUS.unknown,
      refusal: null,
      detail: null,
    });
  });
});

describe("exitUnavailable", () => {
  it("keeps the failure's kind and says the deck's sentence, never the chain's", () => {
    const config = new VenueError({ kind: "config", message: "the chain has no VenueSettlement.exitDelay: check VENUE_PALLET" });
    expect(exitUnavailable(config)).toEqual({ state: "unavailable", reason: EXIT_STATUS.unreadable, kind: "config" });
    expect(exitUnavailable(new Error("socket closed"))).toEqual({ state: "unavailable", reason: EXIT_STATUS.unreadable, kind: "unknown" });
    expect(EXIT_STATUS.unreadable).not.toMatch(/VENUE_PALLET|exitDelay|chain/);
  });
});

describe("the exit deck (src/copy/exitStatus.ts)", () => {
  it("has a reason for every refusal the venue names, and only those", () => {
    expect(Object.keys(EXIT_STATUS.reason).sort()).toEqual([...NAMES].sort());
  });

  it("passes the copy checks with no allowed jargon, in at most 15 words a sentence", () => {
    const all = [...Object.values(EXIT_STATUS.reason), EXIT_STATUS.recovered, EXIT_STATUS.unknown, EXIT_STATUS.unreadable, EXIT_STATUS.open];
    for (const text of all) expect(copyProblems(text)).toEqual([]);
    // Twin: the venue's own sentences are not beginner words, which is why they are details only.
    expect(NAMES.some((name) => copyProblems(EXIT_REFUSALS[name]).length > 0)).toBe(true);
  });

  it("promises no outcome for a dispute (review of sprint 10)", () => {
    expect(EXIT_STATUS.reason.DisputePending).toMatch(/cannot/);
    expect(EXIT_STATUS.reason.DisputePending).not.toMatch(/You can take/);
  });
});
