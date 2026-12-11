import { COLLECT } from "@/copy/collect";
import { TERMS } from "@/copy/terms";
import { describe, it, expect } from "vitest";

import {
  claimState,
  isClaimable,
  isSettling,
  isHeld,
  claimHint,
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

  it("reads a venue status by the word before its reason", () => {
    // venue/funds.ts says why after a colon; the word is what decides the panel.
    expect(isClaimable("READY: fast lane, paid at once")).toBe(true);
    expect(isClaimable("READY: slow lane")).toBe(true);
    expect(isSettling("WAITING: slow lane opens at block 1240 (now 1100)")).toBe(true);
    expect(isSettling("DISPUTED: no lane pays while a signer's dispute stands")).toBe(true);
    expect(isSettling("PENDING: waiting for the next snapshot")).toBe(true);
    for (const done of ["CLAIMED", "RETURNED: credited back to your trading balance", "REVOKED: governance's recovery snapshot holds it"]) {
      expect(isClaimable(done)).toBe(false);
      expect(isSettling(done)).toBe(false);
    }
    // A reason that happens to contain the word decides nothing.
    expect(isClaimable("WAITING: not READY yet")).toBe(false);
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
    expect(claimState([w("PENDING")])).toEqual({ kind: "settling", pending: 1, held: 0 });
    expect(claimState([w("CONFIRMED"), w("PENDING")])).toEqual({
      kind: "settling",
      pending: 2,
      held: 0,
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
  it("never promises arrival before the collect step (review of sprint 2)", () => {
    // Positive twin: the not-ready sentence names the step that remains.
    expect(COLLECT.notReadyOne.toLowerCase()).toContain(TERMS.collect.toLowerCase());
    for (const text of [COLLECT.notReadyOne, COLLECT.notReadyMany("2"), COLLECT.wait]) {
      expect(text.toLowerCase()).not.toContain("on their way");
      expect(text.toLowerCase()).not.toContain("credited");
    }
  });

  it("says the network sends a ready send, and names collecting by hand and its fee as the fallback", () => {
    // Ruling 74: the verifiers pay a ready send. Positive twin of the line above: the
    // not-ready lines still name the step that remains, and the ready ones do not.
    expect(COLLECT.readyOne.toLowerCase()).not.toContain(TERMS.collect.toLowerCase());
    expect(COLLECT.readyMany("2").toLowerCase()).not.toContain(TERMS.collect.toLowerCase());
    expect(COLLECT.fallback.toLowerCase()).toContain(TERMS.collect.toLowerCase());
    expect(COLLECT.fallback).toContain(TERMS.history);
    expect(COLLECT.fallback.toLowerCase()).toContain("fee");
    expect(COLLECT.afterSend.toLowerCase()).not.toContain("fee");
  });

  it.each([[1, "PDEX"], [3, "PDEX"], [1, ""], [3, ""]] as const)(
    "describes wallet confirmations and fees only as a fallback (%i sends, fee coin '%s')",
    (count, coin) => {
      const hint = claimHint(count, coin);
      expect(hint).toMatch(/^If they do not arrive, you can collect them yourself\./);
      expect(hint).toContain(count === 1 ? "once" : "3 times");
      expect(hint).toContain(coin ? "PDEX network fee" : "small network fee");
    }
  );

  it("makes clear a wallet is needed only for manual collection", () => {
    expect(COLLECT.needsWallet).toMatch(/only .*collect .*yourself/i);
  });

  it("warns that claiming costs a fee, in the displayed symbol", () => {
    // Someone who just emptied their trading balance may not hold the native
    // token this needs. Saying so beside the button beats a failed signature.
    expect(claimHint(1, "PDEX")).toBe(COLLECT.feeOne("PDEX"));
    expect(claimHint(1, "PDEX").toLowerCase()).toContain("fee");
  });

  it("never prints an empty fee coin", () => {
    // Unknown is said in words; the known case above is the positive twin.
    expect(claimHint(1, "")).toBe(COLLECT.feeOneCoinUnknown);
    expect(claimHint(3, " ")).toBe(COLLECT.feeManyCoinUnknown("3"));
    expect(claimHint(1, "")).not.toContain("small  ");
  });

  it("says a snapshot of several withdrawals is as many transactions, each with its fee", () => {
    // venue api.md §7: each withdrawal is paid by its own claim, and this chain has no batch call.
    const many = claimHint(3, "PDEX");
    expect(many).toBe(COLLECT.feeMany("3", "PDEX"));
    expect(many).toContain("3 times");
    expect(many.toLowerCase()).toContain("each costs");
    expect(many.toLowerCase()).not.toContain("one small");
  });
});

describe("a dispute hold (venue ruling 82, sprint 10)", () => {
  // The exact text the venue service writes for ruling 82's hold (venue/funds.ts laneStatus).
  const HELD = "DISPUTED: the slow lane waits for a dispute on an earlier snapshot";

  it("is settling and never claimable, so no Collect button is offered for it", () => {
    expect(isClaimable(HELD)).toBe(false);
    expect(isSettling(HELD)).toBe(true);
    expect(isHeld(HELD)).toBe(true);
    // Positive twin: the slow lane without a dispute is claimable.
    expect(isClaimable("READY: slow lane")).toBe(true);
    expect(isHeld("READY: slow lane")).toBe(false);
  });

  it("counts held sends apart from the others that are not ready", () => {
    expect(claimState([w(HELD), w("WAITING: slow lane opens at block 1300 (now 1100)")])).toEqual({
      kind: "settling",
      pending: 2,
      held: 1,
    });
  });

  it("leaves a held send out of the collect groups beside a ready one", () => {
    const s = claimState([w(HELD, 4), w("READY: fast lane, paid at once", 5)]);
    if (s.kind !== "claimable") throw new Error("expected claimable");
    expect(s.groups.map((g) => g.sid)).toEqual([5]);
    expect(s.assetCount).toBe(1);
  });

  it("holds the other disputes too, by the word before the reason", () => {
    expect(isHeld("DISPUTED: no lane pays while a signer's dispute stands")).toBe(true);
    expect(isHeld("WAITING: not DISPUTED")).toBe(false);
    expect(isHeld(undefined)).toBe(false);
  });
});

it.each([null, "", "2", -1, 1.5, Number.MAX_SAFE_INTEGER + 1])("does not offer collection for an invalid snapshot reference %s", sid => {
  expect(claimState([{ snapshot_id: sid, status: "READY" }])).toEqual({ kind: "none" });
});

it("does not assume the size of a collection fee before pricing it", () => {
  for (const count of [1, 2]) for (const symbol of ["UNIT", ""]) {
    expect(claimHint(count, symbol)).not.toMatch(/small/i);
  }
});
