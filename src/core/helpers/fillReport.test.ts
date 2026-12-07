import { describe, it, expect } from "vitest";
import { describeFill, fillAmounts, fillTitle, formatQty } from "./fillReport";
import { FILL_REPORT } from "@/copy/fillReport";

/*
 * Ground truth, from the 1 September report with a balance reconciliation
 * attached:
 *
 *   Rested Sell 3 PDEX @ 0.52. Bought 2.5 @ 0.52 against it. The 0.5 remainder
 *   was worth 0.26 USDT, under the ~1 USDT minimum, so the engine cancelled it
 *   and credited it back.
 *
 *   Toast said:  "Filled exchange limit sell order for 3 PDEX"
 *   Truth was:   2.5 PDEX on both sides, per Trade History.
 *
 * The wire sends both quantities as strings, so every test uses strings.
 */

const REPORTED = { quantity: "3", filledQuantity: "2.5" };

describe("fillAmounts", () => {
  it("reports the reported case: 2.5 of 3, remainder 0.5", () => {
    expect(fillAmounts(REPORTED)).toEqual({
      filled: "2.5",
      ordered: "3",
      remainder: "0.5",
      complete: false,
    });
  });

  it("calls a full fill complete", () => {
    const a = fillAmounts({ quantity: "2.5", filledQuantity: "2.5" });
    expect(a.complete).toBe(true);
    expect(a.remainder).toBe("0");
  });

  it("never invents a negative remainder", () => {
    // A market order's placed quantity can be denominated differently from its
    // fill. Overstating a cancellation is the same class of lie as overstating
    // a fill, so this resolves to "complete" rather than a nonsense number.
    const a = fillAmounts({ quantity: "1", filledQuantity: "5" });
    expect(a.remainder).toBe("0");
    expect(a.complete).toBe(true);
  });

  it("survives missing, null and unparseable values, and calls them unknown, not 0", () => {
    // This asserted `filled` was 0, which is how "Filled 0 PDEX" reached a
    // notice (review of sprint 1). Unknown is null.
    for (const o of [
      null,
      undefined,
      {},
      { quantity: null, filledQuantity: null },
      { quantity: "abc", filledQuantity: "xyz" },
      { quantity: "3", filledQuantity: "12abc" },
    ]) {
      expect(() => fillAmounts(o)).not.toThrow();
      expect(fillAmounts(o).filled).toBeNull();
      expect(fillAmounts(o).complete).toBeNull();
    }
  });

  it("keeps a real zero fill as zero", () => {
    // Positive twin of the null above.
    expect(fillAmounts({ quantity: "3", filledQuantity: "0" })).toEqual({ filled: "0", ordered: "3", remainder: "3", complete: false });
  });
});

describe("describeFill - the sentence that was wrong", () => {
  it("NEVER reports the ordered size as the filled size", () => {
    // THE bug, in one assertion. The old text was
    // "Filled exchange limit sell order for 3 PDEX".
    const text = describeFill({
      order: REPORTED,
      baseTicker: "PDEX",
      quoteTicker: "USDT",
      closed: true,
    });
    expect(text).toContain("2.5");
    expect(text).not.toMatch(/Filled 3 PDEX/);
  });

  it("names the cancelled remainder, which nothing did before", () => {
    // "the cancellation happens completely silently, bundled invisibly inside a
    // notification that claims full execution."
    const text = describeFill({
      order: REPORTED,
      baseTicker: "PDEX",
      quoteTicker: "USDT",
      closed: true,
    });
    expect(text).toContain("0.5");
    expect(text).toMatch(/cancelled/i);
    // It does not know why the remainder closed, so it gives no reason.
    expect(text).not.toMatch(/minimum|because|\(/i);
  });

  it("does NOT claim a cancellation while the order is still open", () => {
    // A resting partial may yet fill. Claiming it was cancelled is the same
    // mistake in the opposite direction.
    const text = describeFill({
      order: REPORTED,
      baseTicker: "PDEX",
      quoteTicker: "USDT",
      closed: false,
    });
    expect(text).toMatch(/still waiting/i);
    expect(text).not.toMatch(/cancelled/i);
  });

  it("stays simple for an ordinary complete fill", () => {
    const text = describeFill({
      order: { quantity: "2.5", filledQuantity: "2.5" },
      baseTicker: "PDEX",
      quoteTicker: "USDT",
      closed: true,
    });
    expect(text).toBe("2.5 PDEX traded in PDEX/USDT.");
    expect(text).not.toMatch(/of|remaining/);
  });
});

describe("a fill with an amount nobody sent", () => {
  it("says it is not known, never 'Filled 0'", () => {
    const text = describeFill({ order: { quantity: "3" }, baseTicker: "PDEX", quoteTicker: "USDT", closed: true });
    expect(text).toBe(FILL_REPORT.amountUnknown("PDEX"));
    expect(text).not.toMatch(/Filled 0/);
  });

  it("states what traded when only the placed size is missing, claiming no remainder", () => {
    const text = describeFill({ order: { filledQuantity: "2.5" }, baseTicker: "PDEX", quoteTicker: "USDT", closed: true });
    expect(text).toBe("2.5 PDEX traded in PDEX/USDT.");
  });

  it("titles it neither Filled nor Partially Filled", () => {
    expect(fillTitle({ order: {}, tradeLabel: "Sell at your price", closed: true })).toBe("Sell at your price: trade update");
  });
});

describe("fillTitle", () => {
  it("does not say 'Filled' for an order that only partly filled", () => {
    // The title is the part most people read.
    expect(
      fillTitle({
        order: REPORTED,
        tradeLabel: "Sell at your price",
        closed: true,
      })
    ).toBe("Sell at your price: Part done");
  });

  it("says Filled for a complete fill", () => {
    expect(
      fillTitle({
        order: { quantity: "3", filledQuantity: "3" },
        tradeLabel: "Sell at your price",
        closed: true,
      })
    ).toBe("Sell at your price: Done");
  });
});

describe("formatQty", () => {
  it("never prints exponent notation for a dust remainder", () => {
    // Remainders are exactly where this gets used, and String(1e-8) is "1e-8".
    expect(formatQty(0.00000005)).not.toContain("e-");
  });

  it("does not pad a clean number with zeros", () => {
    expect(formatQty(2.5)).toBe("2.5");
    expect(formatQty(3)).toBe("3");
  });

  it("survives NaN and Infinity", () => {
    expect(formatQty(NaN)).toBeNull();
    expect(formatQty(Infinity)).toBeNull();
  });
});

describe("exact amounts in the user's trade notice", () => {
  const filled = "9007199254740993.000000000001";
  const ordered = "9007199254740993.000000000003";
  it.each([[true, "was cancelled"], [false, "is still waiting"]] as const)(
    "keeps the smallest open or closed remainder (closed=%s)", (closed, ending) => {
      const order = { quantity: ordered, filledQuantity: filled };
      expect(fillAmounts(order)).toEqual({ filled, ordered, remainder: "0.000000000002", complete: false });
      expect(describeFill({ order, baseTicker: "BASE", quoteTicker: "USD", closed }))
        .toBe(`${filled} of ${ordered} BASE traded in BASE/USD. The remaining 0.000000000002 BASE ${ending}.`);
      expect(fillTitle({ order, tradeLabel: "Buy now", closed })).toBe("Buy now: Part done");
    });
  it("preserves decimal units below the former display cutoff", () => {
    expect(formatQty(0.000000000001)).toBe("0.000000000001");
    expect(formatQty("0002.50000")).toBe("2.5");
    expect(formatQty("0x11")).toBeNull();
    expect(formatQty("2junk")).toBeNull();
  });
});
