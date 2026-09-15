import { describe, it, expect } from "vitest";

import {
  claimState,
  isClaimable,
  isSettling,
  claimHint,
  withdrawAcceptedMessage,
} from "./claims";

/*
 * The defect under test is not a wrong number, it is a missing step. Moving
 * trading -> funding takes two actions and the app only ever did the first, so
 * withdrawn funds sat claimable with nothing in the UI able to claim them.
 *
 * These pin the two things that made it invisible: "nothing is ready" must not
 * render as "you have nothing", and a status that arrives in unexpected case
 * must not silently hide the Claim button.
 */

const w = (status: string, sid = 1) => ({ snapshot_id: sid, status, amount: "5" });

describe("isClaimable", () => {
  it("is true only for READY", () => {
    expect(isClaimable("READY")).toBe(true);
    expect(isClaimable("PENDING")).toBe(false);
    expect(isClaimable("CONFIRMED")).toBe(false);
    expect(isClaimable("FAILED")).toBe(false);
  });

  it("tolerates case and whitespace from the engine", () => {
    // This value crosses a network boundary as a string, and the two engine
    // generations already disagreed once about response shape. A casing change
    // here would hide the Claim button with no error anywhere.
    expect(isClaimable("ready")).toBe(true);
    expect(isClaimable(" Ready ")).toBe(true);
  });

  it("is false for junk rather than throwing", () => {
    expect(isClaimable(null)).toBe(false);
    expect(isClaimable(undefined)).toBe(false);
    expect(isClaimable(7)).toBe(false);
  });
});

describe("isSettling - money in flight is not money absent", () => {
  it("counts the in-flight statuses", () => {
    expect(isSettling("PENDING")).toBe(true);
    expect(isSettling("CONFIRMED")).toBe(true);
    expect(isSettling("INQUEUE")).toBe(true);
  });

  it("excludes READY and FAILED", () => {
    // READY is claimable, which is a different message. FAILED is not coming.
    expect(isSettling("READY")).toBe(false);
    expect(isSettling("FAILED")).toBe(false);
  });
});

describe("claimState", () => {
  it("says none when there is genuinely nothing", () => {
    expect(claimState([])).toEqual({ kind: "none" });
    expect(claimState(null)).toEqual({ kind: "none" });
    expect(claimState(undefined)).toEqual({ kind: "none" });
  });

  it("distinguishes SETTLING from none", () => {
    /*
      The important one. core's groupWithdrawsBySnapShotIds filters to READY
      before it groups, so reading only its output makes a pending withdrawal
      indistinguishable from no withdrawal - and the user who just moved funds
      is shown an empty panel.
    */
    expect(claimState([w("PENDING")])).toEqual({ kind: "settling", pending: 1 });
    expect(claimState([w("CONFIRMED"), w("PENDING")])).toEqual({
      kind: "settling",
      pending: 2,
    });
  });

  it("groups claimable withdrawals by snapshot, not by asset", () => {
    // claimWithdraw takes a snapshot id. One signature releases everything in
    // it, so the snapshot is the unit the user acts on.
    const s = claimState([w("READY", 10), w("READY", 10), w("READY", 11)]);
    expect(s.kind).toBe("claimable");
    if (s.kind !== "claimable") throw new Error("expected claimable");
    expect(s.groups.map((g) => g.sid)).toEqual([10, 11]);
    expect(s.groups[0].items).toHaveLength(2);
    expect(s.assetCount).toBe(3);
  });

  it("keeps first-seen order so the list does not reshuffle between polls", () => {
    const s = claimState([w("READY", 99), w("READY", 3), w("READY", 99)]);
    if (s.kind !== "claimable") throw new Error("expected claimable");
    expect(s.groups.map((g) => g.sid)).toEqual([99, 3]);
  });

  it("reports claimable even when something else is still settling", () => {
    // Claimable wins: there is an action available now, and that is what the
    // screen should lead with.
    const s = claimState([w("PENDING", 1), w("READY", 2)]);
    expect(s.kind).toBe("claimable");
  });

  it("ignores a row with an unusable snapshot id rather than grouping it as NaN", () => {
    const s = claimState([
      { snapshot_id: "not-a-number", status: "READY" },
      w("READY", 5),
    ]);
    if (s.kind !== "claimable") throw new Error("expected claimable");
    expect(s.groups.map((g) => g.sid)).toEqual([5]);
  });

  it("returns none if every claimable row had an unusable snapshot id", () => {
    // Better to say nothing is claimable than to offer a button that would
    // submit claimWithdraw(NaN).
    expect(claimState([{ snapshot_id: undefined, status: "READY" }])).toEqual({
      kind: "none",
    });
  });
});

describe("the copy", () => {
  it("no longer promises the funds arrive on their own", () => {
    const msg = withdrawAcceptedMessage();
    expect(msg.toLowerCase()).not.toContain("credited in a few minutes");
    // It has to name the action the user still has to take.
    expect(msg.toLowerCase()).toContain("claim");
  });

  it("warns that claiming costs a fee, in the displayed symbol", () => {
    // Someone who just emptied their trading balance may not hold the native
    // token this needs. Saying so beside the button beats a failed signature.
    expect(claimHint(1, "AKSUM")).toContain("AKSUM");
    expect(claimHint(1, "AKSUM").toLowerCase()).toContain("fee");
  });

  it("says ONE fee for a multi-asset snapshot, not one each", () => {
    const many = claimHint(3, "AKSUM");
    expect(many).toContain("3");
    expect(many.toLowerCase()).toContain("one small");
    expect(many.toLowerCase()).toContain("not one each");
  });
});
