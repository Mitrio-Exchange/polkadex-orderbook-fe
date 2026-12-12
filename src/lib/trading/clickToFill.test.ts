import { describe, it, expect } from "vitest";

import {
  rawPrice,
  rawSize,
  toPlainDecimal,
  fillablePrice,
  fillableSize,
  fillIntent,
  fillLabel,
} from "./clickToFill";
import { num } from "@/lib/format";

/*
 * Two of these tests are about a number surviving a journey, not about a
 * feature. They are the reason the module exists:
 *
 *   - the row DISPLAYS `num(price)`, which groups thousands, and the form must
 *     receive the raw value instead (learnings 1.9)
 *   - a small price round-tripped through JavaScript becomes "1e-7", which
 *     rust_decimal rejects (learnings 7.2d)
 */

describe("reading a row in either shape", () => {
  it("reads a tuple", () => {
    expect(rawPrice([1.5, 200])).toBe(1.5);
    expect(rawSize([1.5, 200])).toBe(200);
  });

  it("reads an object, under either size key", () => {
    expect(rawPrice({ price: 1.5 })).toBe(1.5);
    expect(rawSize({ price: 1.5, amount: 200 })).toBe(200);
    expect(rawSize({ price: 1.5, qty: 300 })).toBe(300);
  });

  it("prefers amount over qty when a row carries both", () => {
    // Arbitrary but fixed, so two rows of the same shape cannot disagree.
    expect(rawSize({ amount: 1, qty: 2 })).toBe(1);
  });

  it("returns undefined rather than guessing when the field is absent", () => {
    expect(rawPrice({})).toBeUndefined();
    expect(rawSize({ price: 1 })).toBeUndefined();
    expect(rawPrice([])).toBeUndefined();
  });
});

describe("toPlainDecimal", () => {
  it("passes an engine string through untouched", () => {
    /*
      Not re-parsed and re-printed. The engine sent this string; a round trip
      can only lose digits, and the withdraw contract in learnings 7.2d is
      explicit that the string has to survive end to end.
    */
    expect(toPlainDecimal("0.000000123456789012345")).toBe("0.000000123456789012345");
    expect(toPlainDecimal("1234.50")).toBe("1234.50");
  });

  it("trims surrounding whitespace", () => {
    expect(toPlainDecimal("  1.5  ")).toBe("1.5");
  });

  it("NEVER returns scientific notation", () => {
    /*
      THE ONE THAT REACHES THE ENGINE. `String(0.0000001)` is "1e-7".
      rust_decimal rejects it, so the order fails at signing time with a message
      about the payload rather than about the price.
    */
    expect(toPlainDecimal(0.0000001)).toBe("0.0000001");
    expect(toPlainDecimal(1e-7)).toBe("0.0000001");
    expect(toPlainDecimal(1.5e-9)).toBe("0.0000000015");
    // Including when the ENGINE is the one that sent exponent form.
    expect(toPlainDecimal("1e-7")).toBe("0.0000001");

    for (const v of [1e-7, 2.5e-8, 1e-10, 0.0000005]) {
      expect(toPlainDecimal(v)).not.toMatch(/[eE]/);
    }
  });

  it("does not mangle ordinary numbers while doing that", () => {
    expect(toPlainDecimal(1.5)).toBe("1.5");
    expect(toPlainDecimal(1234.5)).toBe("1234.5");
    expect(toPlainDecimal(0.1)).toBe("0.1");
  });

  it("refuses anything that is not a usable price", () => {
    /*
      Null is a real answer here. Learnings 7.5: on a financial product an
      identifier that resolves to nothing must resolve to NOTHING - filling "0"
      would put a real number in a price field.
    */
    for (const v of [0, -1, "0", "-1", NaN, Infinity, "", "   ", "abc", null, undefined, {}, []]) {
      expect(toPlainDecimal(v)).toBeNull();
    }
  });
});

describe("the displayed value is not the filled value", () => {
  it("fills the raw price where the row shows a grouped one", () => {
    /*
      THE BUG THIS PREVENTS. The book renders `num(price)`. Handing that string
      to the price input sends "1,234.50" to the engine - and it looks right on
      screen the whole time, which is why it would survive review.
    */
    const row = [1234.5, 10];
    const shown = num(1234.5);
    expect(shown).toContain(",");
    expect(fillablePrice(row)).toBe("1234.5");
    expect(fillablePrice(row)).not.toContain(",");
  });

  it("fills a size the same way", () => {
    expect(fillableSize([1.5, 12345.678])).toBe("12345.678");
  });
});

describe("fillIntent", () => {
  it("forces LIMIT, because a price means nothing on a market order", () => {
    /*
      THE HALF THAT WOULD HAVE BEEN FORGOTTEN. The Pro form does not even render
      the price field while MARKET is selected, so a click would set a value on
      an invisible control and the feature would read as doing nothing - the
      5.8a defect, reported twice in OFE before anyone traced it.
    */
    const intent = fillIntent([1.5, 10], "MARKET");
    expect(intent).toEqual({ price: "1.5", type: "LIMIT", switchedType: true });
  });

  it("reports that it did NOT switch when the form was already on limit", () => {
    // So the UI can mention the change only when there was one. Announcing a
    // change that did not happen is its own small lie.
    expect(fillIntent([1.5, 10], "LIMIT")?.switchedType).toBe(false);
  });

  it("never touches side or amount", () => {
    /*
      Deliberate, and the reason is worth keeping. Flipping side would mean a
      user who clicked to READ a price finds Buy has become Sell, with submit as
      the next thing they press. Filling amount too would leave a COMPLETE order
      on screen after one stray click.
    */
    const intent = fillIntent([1.5, 10], "LIMIT")!;
    expect(Object.keys(intent).sort()).toEqual(["price", "switchedType", "type"]);
  });

  it("returns null for a row it cannot price, so the row is not clickable", () => {
    expect(fillIntent([0, 10], "LIMIT")).toBeNull();
    expect(fillIntent([null, 10], "LIMIT")).toBeNull();
    expect(fillIntent({}, "LIMIT")).toBeNull();
    // An empty book renders placeholder rows; clicking one must not clear a
    // price the user already typed.
    expect(fillIntent([], "LIMIT")).toBeNull();
  });
});

describe("fillLabel", () => {
  it("omits empty quote units and trims padded ones", () => {
    expect(fillLabel(["1.25", 2], "down", "  ")).toBe("Use ask price 1.25");
    expect(fillLabel(["1.25", 2], "up", " VQ ")).toBe("Use bid price 1.25 VQ");
  });

  it("says what pressing the row does, not just the number", () => {
    // A row reading "0.42 1,500" to a screen reader says nothing about what it
    // is for.
    const label = fillLabel([0.42, 1500], "up", "USDT");
    expect(label).toMatch(/^Use bid price 0\.42 USDT$/);
    expect(fillLabel([0.42, 1500], "down", "USDT")).toContain("ask price");
  });

  it("copes with no quote ticker rather than printing undefined", () => {
    expect(fillLabel([0.42, 1500], "up")).toBe("Use bid price 0.42");
    expect(fillLabel([0.42, 1500], "up", null)).not.toContain("null");
  });

  it("says the price is unavailable rather than inventing one", () => {
    expect(fillLabel([0, 1], "up", "USDT")).toBe("No price to use");
  });

  it("quotes the raw price, matching what the click will fill", () => {
    // If the label and the fill could disagree, the label would be announcing a
    // different number from the one the form receives.
    const row = [1234.5, 1];
    expect(fillLabel(row, "up")).toContain(fillablePrice(row)!);
  });
});
