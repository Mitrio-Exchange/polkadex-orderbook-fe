import { describe, it, expect } from "vitest";

import { dayChange } from "./dayChange";

describe("dayChange", () => {
  it("computes change and percent from open and close", () => {
    expect(dayChange("1.00", "1.10", 4)).toEqual({ priceChange24Hr: 0.1, priceChangePercent24Hr: 10 });
    expect(dayChange(2, 1, 2)).toEqual({ priceChange24Hr: -1, priceChangePercent24Hr: -50 });
  });

  it("never returns Infinity for a zero open", () => {
    // (close - 0) / 0 is Infinity, and the old guard was isNaN, which
    // Infinity passes. The Markets list could read "+Infinity%".
    expect(dayChange(0, 5, 2)).toEqual({ priceChange24Hr: null, priceChangePercent24Hr: null });
  });

  it("says UNKNOWN, not 0, when it cannot be computed", () => {
    // The old code turned every unknowable case into a flat 0.00%.
    for (const [open, close] of [
      [undefined, 1],
      [1, undefined],
      [null, 1],
      ["abc", 1],
      [1, "abc"],
      [-1, 1],
    ]) {
      expect(dayChange(open, close, 2)).toEqual({
        priceChange24Hr: null,
        priceChangePercent24Hr: null,
      });
    }
  });

  it("keeps two places on the percent whatever the price precision", () => {
    // Rounding the percent to a whole-unit market's price precision made 2.7% read 3%.
    expect(dayChange(100, 102.7, 0).priceChangePercent24Hr).toBe(2.7);
  });

  it("reports a genuinely flat day as 0, which is known", () => {
    expect(dayChange(1, 1, 2)).toEqual({ priceChange24Hr: 0, priceChangePercent24Hr: 0 });
  });
});
