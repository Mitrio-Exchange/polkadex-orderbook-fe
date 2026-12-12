import { describe, expect, it } from "vitest";

import { amountForDisplay, canSubmitAmount, describeAmountProblem } from "./amountInput";

describe("describeAmountProblem", () => {
  it("does not suggest a smaller positive amount when the balance is zero", () => {
    const message = describeAmountProblem("1", { balance: 0, ticker: "Unit" });
    expect(message).toContain("0 Unit");
    expect(message).toMatch(/check.*balance/i);
    expect(message).not.toMatch(/smaller|reduce|lower/i);
  });

  it("names the minimum and the coin and explains how to correct it", () => {
    const message = describeAmountProblem(".1", { min: 0.25, ticker: "Unit" });
    expect(message).toContain("0.25 Unit");
    expect(message).toMatch(/at least|larger|raise/i);
  });

  it("explains the decimal format with a valid example", () => {
    const message = describeAmountProblem("1..2");
    expect(message).toContain("digits");
    expect(message).toMatch(/0[.]5/);
  });

  it("gives an over-balance amount a correction without inventing a ticker", () => {
    const message = describeAmountProblem("3", { balance: 2 });
    expect(message).toContain("2");
    expect(message).toMatch(/smaller|reduce|lower/i);
    expect(message).not.toMatch(/undefined|null/);
  });

  it("says nothing about a field the user has not filled in", () => {
    // Flashing a complaint mid-keystroke reads as though the field is broken.
    expect(describeAmountProblem("")).toBeNull();
    expect(describeAmountProblem("   ")).toBeNull();
    expect(describeAmountProblem(".")).toBeNull();
  });

  it("accepts the shapes people actually type", () => {
    for (const good of ["12", "12.5", "0.12", ".12", "12."]) {
      expect(describeAmountProblem(good, { min: 0.001 })).toBeNull();
    }
  });

  it("does not say 'must be a number' about something that IS a number", () => {
    /*
      The reported bug, from the other side. `.12` is a number; the old message
      told the user their input was the wrong KIND of thing, which sent them
      looking for a mistake that was not there. Reported twice, eleven minutes
      apart, because there was nothing about `.12` to fix.
    */
    expect(describeAmountProblem(".12")).toBeNull();
  });

  it("separates 'not a number' from 'too small'", () => {
    // THE POINT. parseFloat("abc") || 0 makes junk into a valid-looking zero,
    // which then fails the minimum and reports a magnitude problem for input
    // whose problem was its characters.
    const junk = describeAmountProblem("abc", { min: 0.001 });
    const small = describeAmountProblem("0.0001", { min: 0.001 });

    expect(junk).toContain("digits");
    expect(junk).not.toContain("smallest");
    expect(small).toContain("smallest");
    expect(small).not.toContain("digits");
  });

  it("rejects the shapes an amount box should never reinterpret", () => {
    // Number() accepts several of these; an amount field must not.
    for (const bad of ["-1", "+1", "1e5", "1,000", " 12", "12 ", "1.2.3", "Infinity", "NaN"]) {
      expect(describeAmountProblem(bad)).toContain("digits");
    }
  });

  it("rejects full-width digits", () => {
    /*
      The ported comment claimed Number("１２") === 12 and that this check was
      what stopped a silent reinterpretation. Verified: it is NaN, and so is
      parseFloat. The rejection is still correct - the real hazard is an
      unhandled NaN reaching arithmetic, not a silent 12 - but the reason
      mattered enough to check rather than repeat.
    */
    expect(Number("１２")).toBeNaN();
    expect(describeAmountProblem("１２")).toContain("digits");
  });

  it("treats an explicit zero as its own problem", () => {
    const msg = describeAmountProblem("0", { min: 0.001 });
    expect(msg).toContain("greater than zero");
  });

  it("tells the user the balance they have rather than making them look", () => {
    const msg = describeAmountProblem("5", { balance: 2.5, ticker: "USDT" });
    expect(msg).toContain("2.5");
    expect(msg).toContain("USDT");
  });

  it("complains about the minimum before the balance", () => {
    // Both wrong: the one they can fix by typing is the useful one to name.
    const msg = describeAmountProblem("0.00001", { min: 0.01, balance: 0 });
    expect(msg).toContain("smallest");
  });
});

describe("canSubmitAmount", () => {
  it("is false for an empty field even though there is no problem to describe", () => {
    /*
      Two different questions. Deriving "can submit" from "has no complaint" is
      how an empty form gets a live submit button - the field is not wrong, it
      is just not filled in.
    */
    expect(describeAmountProblem("")).toBeNull();
    expect(canSubmitAmount("")).toBe(false);
  });

  it("is false for zero and for junk", () => {
    expect(canSubmitAmount("0")).toBe(false);
    expect(canSubmitAmount("abc")).toBe(false);
    expect(canSubmitAmount("12.", { min: 0.001 })).toBe(true);
  });

  it("respects the limits", () => {
    expect(canSubmitAmount("0.5", { min: 1 })).toBe(false);
    expect(canSubmitAmount("5", { balance: 2 })).toBe(false);
    expect(canSubmitAmount("1.5", { min: 1, balance: 2 })).toBe(true);
  });
});

describe("amountForDisplay", () => {
  it("is 0 for junk so an estimate renders a number rather than NaN", () => {
    expect(amountForDisplay("abc")).toBe(0);
    expect(amountForDisplay("")).toBe(0);
  });

  it("is the real value for real input, including a leading dot", () => {
    expect(amountForDisplay(".12")).toBe(0.12);
    expect(amountForDisplay("12.")).toBe(12);
  });
});
