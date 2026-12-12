import { describe, expect, it } from "vitest";

import {
  floorUnits,
  lotsText,
  numberText,
  parseDecimal,
  perLotPrice,
  priceText,
  ratioText,
  textUnits,
  unitsText,
  type Scale,
} from "./units";

// The testnet's market native_local:7: lot 10^9 of a 12-decimal base, tick 1 of a 6-decimal quote.
const S: Scale = { lot: 1_000_000_000n, tick: 1n, baseDecimals: 12, quoteDecimals: 6 };

describe("parseDecimal", () => {
  it("reads every way a person writes a decimal, and drops zeros that carry no precision", () => {
    expect(parseDecimal("12")).toEqual({ digits: 12n, scale: 0 });
    expect(parseDecimal("12.50")).toEqual({ digits: 125n, scale: 1 });
    expect(parseDecimal(".5")).toEqual({ digits: 5n, scale: 1 });
    expect(parseDecimal("12.")).toEqual({ digits: 12n, scale: 0 });
    expect(parseDecimal(" 0.001 ")).toEqual({ digits: 1n, scale: 3 });
  });

  it("refuses what is not a plain non-negative decimal", () => {
    for (const text of ["", ".", "-1", "1e-7", "1,5", "abc", "1.2.3"]) expect(parseDecimal(text)).toBeNull();
  });
});

describe("numberText", () => {
  it("never writes exponent form, which String() does below 1e-6", () => {
    expect(numberText(1e-7)).toBe("0.0000001");
    expect(numberText(1.5e-9)).toBe("0.0000000015");
    expect(numberText(2e21)).toBe("2000000000000000000000");
    expect(numberText(0.001)).toBe("0.001");
    expect(numberText(12)).toBe("12");
  });

  it("has no text for a number that is not a non-negative finite amount", () => {
    for (const n of [Number.NaN, Number.POSITIVE_INFINITY, -1]) expect(numberText(n)).toBeNull();
  });
});

describe("ratioText and unitsText", () => {
  it("cut, never round, and drop trailing zeros", () => {
    expect(ratioText(2n, 3n, 4)).toBe("0.6666");
    expect(ratioText(10n, 4n)).toBe("2.5");
    expect(ratioText(8n, 4n)).toBe("2");
    expect(unitsText("1500000", 6)).toBe("1.5");
    expect(unitsText(1n, 12)).toBe("0.000000000001");
    expect(unitsText("0", 6)).toBe("0");
  });

  it("textUnits reads back what unitsText wrote, and refuses a finer amount than one unit", () => {
    for (const units of [0n, 1n, 1_500_000n, 123_456_789_012n]) expect(textUnits(unitsText(units, 6), 6)).toBe(units);
    expect(textUnits("0.0000001", 6)).toBeNull();
    expect(textUnits("1.000000", 6)).toBe(1_000_000n);
  });
});

describe("prices per lot (api.md §2)", () => {
  it("shows a price per lot as quote tokens per whole base token", () => {
    // 1000 quote units for 10^9 base units is 0.001 VQ for 0.001 Unit: 1 VQ a Unit.
    expect(priceText(1000n, S)).toBe("1");
    expect(priceText(1n, S)).toBe("0.001");
    expect(priceText("1500", S)).toBe("1.5");
  });

  it("turns a price a person typed back into a whole price per lot, or refuses it", () => {
    expect(perLotPrice("1", S)).toBe(1000n);
    expect(perLotPrice("1.5", S)).toBe(1500n);
    expect(perLotPrice("0.001", S)).toBe(1n);
    // Finer than one quote unit per lot.
    expect(perLotPrice("1.0005", S)).toBeNull();
    expect(perLotPrice("abc", S)).toBeNull();
  });

  it("round-trips every tick of a range", () => {
    for (let p = 1n; p <= 5000n; p += 7n) expect(perLotPrice(priceText(p, S), S)).toBe(p);
  });

  it("shows lots as base tokens", () => {
    expect(lotsText(1n, S)).toBe("0.001");
    expect(lotsText("2500", S)).toBe("2.5");
  });
});

describe("floorUnits", () => {
  it("cuts an amount to the asset's places, never rounding it up past what was there", () => {
    expect(floorUnits(0.1 + 0.2, 6)).toBe(300_000n);
    expect(floorUnits("1.9999999", 6)).toBe(1_999_999n);
    expect(floorUnits(2, 12)).toBe(2_000_000_000_000n);
    expect(floorUnits("0.0000001", 6)).toBe(0n);
  });

  it.each(["12..3", "1.2.3", "1.234567x", "2.0000001e2"])("checks all of %s before cutting places", text => {
    expect(floorUnits(text, 6)).toBeNull();
  });

  it("bounds the final units and accepts the largest exact amount", () => {
    const maximum = (1n << 128n) - 1n;
    expect(floorUnits(maximum.toString(), 0)).toBe(maximum);
    expect(floorUnits("  .59 ", 1)).toBe(5n);
    expect(floorUnits("2.", 0)).toBe(2n);
    expect(floorUnits((maximum + 1n).toString(), 0)).toBeNull();
  });

  it("has no units for what is not an amount", () => {
    for (const bad of [Number.NaN, -1, "abc", "1e-7"]) expect(floorUnits(bad, 6)).toBeNull();
  });
});

it("round-trips a book price at 38 quote decimals back to the original wire integer", () => {
  const terms = { baseDecimals: 0, quoteDecimals: 38, lot: 1n, tick: 1n };
  const display = priceText(7n, terms);
  expect(display).toBe("0." + "0".repeat(37) + "7");
  expect(perLotPrice(display, terms)).toBe(7n);
});
