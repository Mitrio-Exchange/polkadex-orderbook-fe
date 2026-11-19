import { describe, expect, it } from "vitest";

import { EXIT_REFUSALS } from "./errors";
import { exitGate, type ExitRecord } from "./exitGate";

type Base = NonNullable<ExitRecord["base"]>;

// Halted at block 100 with ExitDelay 300; the base, snapshot 7, an accepted operator snapshot whose
// dispute window ran to block 350; no dispute open; the finalised head at block 500.
const BASE: Base = { snapshotId: 7, governance: false, status: "accepted", slowLaneOpensAt: 350n };
const OPEN: ExitRecord = { halted: true, haltedSince: 100n, exitDelay: 300n, base: BASE, openDisputes: 0, now: 500n };
const at = (over: Partial<ExitRecord>, base: Partial<Base> = {}) =>
  exitGate({ ...OPEN, ...over, base: over.base === null ? null : { ...BASE, ...base } });

describe("when the forced exit opens (pallet spec §18.14 ruling 82)", () => {
  it("the fixture is an exit that pays now", () => {
    expect(at({})).toEqual({ state: "open", snapshotId: 7 });
  });

  it("is closed while the venue runs, whatever else holds", () => {
    expect(at({ halted: false, openDisputes: 2 }, { status: "revoked" })).toEqual({
      state: "closed",
      refusals: ["NotHalted"],
      opensAt: null,
      now: 500n,
    });
  });

  it("opens ExitDelay blocks after the halt, and says at which block", () => {
    expect(at({ now: 399n })).toEqual({ state: "closed", refusals: ["ExitTooSoon"], opensAt: 400n, now: 399n });
    expect(at({ now: 400n })).toEqual({ state: "open", snapshotId: 7 });
    // A halt with no recorded start counts from block 0, as the pallet counts it.
    expect(at({ haltedSince: null, now: 299n }, { slowLaneOpensAt: 10n })).toMatchObject({ refusals: ["ExitTooSoon"], opensAt: 300n });
  });

  it("waits for the base's dispute window, and the later of the two blocks is when it opens", () => {
    expect(at({}, { slowLaneOpensAt: 600n })).toMatchObject({ refusals: ["DisputeWindowOpen"], opensAt: 600n });
    expect(at({}, { slowLaneOpensAt: 500n })).toEqual({ state: "open", snapshotId: 7 });
    expect(at({ now: 150n }, { slowLaneOpensAt: 600n })).toMatchObject({
      refusals: ["ExitTooSoon", "DisputeWindowOpen"],
      opensAt: 600n,
    });
    expect(at({ now: 150n }, { slowLaneOpensAt: 200n })).toMatchObject({ refusals: ["ExitTooSoon", "DisputeWindowOpen"], opensAt: 400n });
  });

  it("names no block while a dispute is open: governance resolves it first", () => {
    expect(at({ openDisputes: 1 })).toEqual({ state: "closed", refusals: ["DisputePending"], opensAt: null, now: 500n });
    expect(at({ now: 150n, openDisputes: 1 }, { slowLaneOpensAt: 600n })).toMatchObject({
      refusals: ["ExitTooSoon", "DisputeWindowOpen", "DisputePending"],
      opensAt: null,
    });
  });

  it("has no base in a governance recovery, a disputed or revoked snapshot, or none at all", () => {
    for (const base of [{ governance: true }, { status: "disputed" as const }, { status: "revoked" as const }, { status: null }]) {
      expect(at({ openDisputes: 1 }, base)).toEqual({ state: "closed", refusals: ["ExitNotOpen"], opensAt: null, now: 500n });
    }
    expect(at({ base: null, now: 150n })).toMatchObject({ refusals: ["ExitTooSoon", "ExitNotOpen"], opensAt: null });
  });

  it("lists every refusal in the pallet's order, each one worded in errors.ts", () => {
    const order = Object.keys(EXIT_REFUSALS);
    const cases = [
      at({ halted: false }),
      at({ now: 150n, openDisputes: 1 }, { slowLaneOpensAt: 600n }),
      at({ base: null, now: 150n }),
    ];
    for (const gate of cases) {
      expect(gate.state).toBe("closed");
      if (gate.state !== "closed") continue;
      const positions = gate.refusals.map((name) => order.indexOf(name));
      expect(positions.every((p) => p >= 0)).toBe(true);
      expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    }
  });
});
