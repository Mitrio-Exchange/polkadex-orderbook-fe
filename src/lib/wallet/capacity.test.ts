import { describe, expect, it } from "vitest";

import { EXISTENTIAL_PDEX, maxMovable, transferCapacity } from "./capacity";

const base = {
  isNative: true,
  sourceBalance: 10,
  nativeBalance: 10,
  fee: 0.0128,
  spendingFromFunding: true,
};

const blocked = (c: ReturnType<typeof transferCapacity>): string => {
  if (c.movable) throw new Error("expected it to be blocked, but it was movable");
  return c.reason;
};

describe("the 1 PDEX new-user case", () => {
  it("names the existential deposit, NOT the fee", () => {
    /*
      UX learnings 5.11. A user holding exactly 1 PDEX was told "your balance is
      not enough to pay the fee" while the fee was 0.0128 and easily payable.
      What they could not do was keep the 1 PDEX the chain requires. The app
      named the wrong constraint to the one person guaranteed to hit it.
    */
    const reason = blocked(
      transferCapacity({ ...base, sourceBalance: 1, nativeBalance: 1 })
    );

    expect(reason).toContain("must keep 1 PDEX");
    // The lie: fee-only phrasing.
    expect(reason).not.toMatch(/^Your balance is not enough to pay the fee/);
  });

  it("says the number that would work", () => {
    // "Add about X" is actionable; "not enough" is not.
    const reason = blocked(
      transferCapacity({ ...base, sourceBalance: 1, nativeBalance: 1 })
    );
    expect(reason).toContain("Add about");
  });
});

describe("transferCapacity", () => {
  it("reserves the existential deposit plus the fee when spending from funding", () => {
    const c = transferCapacity({ ...base, sourceBalance: 10, fee: 0.0128 });
    expect(c).toEqual({ movable: true, max: 8.9872 });
  });

  it("reserves only the fee when the funding account is not the source", () => {
    // Trading balance is off chain; nothing there needs to stay above ED.
    const c = transferCapacity({ ...base, spendingFromFunding: false, sourceBalance: 10 });
    expect(c.movable && c.max).toBe(9.9872);
  });

  it("lets a non-native asset move in full", () => {
    // Moving USDT does not touch the PDEX that keeps the account alive.
    const c = transferCapacity({
      ...base,
      isNative: false,
      sourceBalance: 250,
      nativeBalance: 5,
    });
    expect(c.movable && c.max).toBe(250);
  });

  it("blocks a non-native move when there is no PDEX for the fee, and says so", () => {
    /*
      Q1a came back No - there is no USDT/PDEX pool - so a fee cannot be paid in
      the asset being moved. The message has to say PDEX, not talk about USDT.
    */
    const reason = blocked(
      transferCapacity({ ...base, isNative: false, sourceBalance: 250, nativeBalance: 0 })
    );
    expect(reason).toContain("PDEX in your funding account for the network fee");
    expect(reason).toContain("You have 0");
  });

  it("checks the fee before the amount, so the message is about the right thing", () => {
    // Both constraints fail here. The one to name is the one the user must fix
    // first, and no amount of reducing the transfer fixes a missing fee.
    const reason = blocked(
      transferCapacity({ ...base, sourceBalance: 0.5, nativeBalance: 0.001 })
    );
    expect(reason).toContain("network fee");
  });

  it("does NOT block when the source balance could not be read", () => {
    const c = transferCapacity({ ...base, sourceBalance: null });
    expect(c).toEqual({ movable: true, max: null });
  });

  it("does not block on an unknown native balance either", () => {
    const c = transferCapacity({ ...base, nativeBalance: null });
    expect(c.movable).toBe(true);
  });

  it("says something useful for an asset the user does not hold", () => {
    const reason = blocked(
      transferCapacity({ ...base, isNative: false, sourceBalance: 0 })
    );
    expect(reason).toContain("none of this asset");
  });

  it("trims floating-point noise off the maximum", () => {
    // 9 - 1 - 0.0128 in binary floating point is not exactly 7.9872, and an
    // amount one ulp over the balance is rejected by the chain.
    const c = transferCapacity({ ...base, sourceBalance: 9 });
    expect(String(c.movable && c.max)).not.toContain("999999");
  });

  it("uses the existential deposit read from the runtime", () => {
    expect(EXISTENTIAL_PDEX).toBe(1);
  });
});

describe("maxMovable", () => {
  it("agrees with the validation, so a Max button cannot argue with the form", () => {
    /*
      If Max filled in the raw balance, pressing it would produce an amount the
      form rejects - the app arguing with itself. Same class as the two
      components with two versions of one fee.
    */
    const input = { ...base, sourceBalance: 10 };
    const max = maxMovable(input);
    const c = transferCapacity(input);
    expect(max).toBe(c.movable ? c.max : null);
  });

  it("is null when nothing can be moved", () => {
    expect(maxMovable({ ...base, sourceBalance: 1, nativeBalance: 1 })).toBeNull();
  });
});
