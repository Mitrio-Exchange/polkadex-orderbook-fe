import { describe, expect, it } from "vitest";

import { num, pct, stepped, usd } from "./format";
import { UNKNOWN_FIGURE, tickerChange } from "@/lib/trading/tickerDisplay";

/*
 * Review 2026-11-18, 3.4 U1. A missing figure rendered as "0", "$0.00" or
 * "0.00%", so "nobody measured this" and "this is zero" were the same pixels.
 */
// The last three are the review's: parseFloat read them as 0, 12 and 1.
const MISSING = [undefined, null, Number.NaN, "", "  ", "abc", Infinity, "0x1A", "12abc", "1,234.5"];

describe("a missing figure is shown as unknown", () => {
  it.each(MISSING.map((v) => [String(v), v]))("num(%s)", (_label, v) => {
    expect(num(v as never)).toBe(UNKNOWN_FIGURE);
  });
  it.each(MISSING.map((v) => [String(v), v]))("usd(%s)", (_label, v) => {
    expect(usd(v as never)).toBe(UNKNOWN_FIGURE);
  });
  it.each(MISSING.map((v) => [String(v), v]))("pct(%s)", (_label, v) => {
    expect(pct(v as never)).toBe(UNKNOWN_FIGURE);
  });
  // Review of #41: stepped read strings with parseFloat, so "12abc" showed as 12.
  it.each(MISSING.map((v) => [String(v), v]))("stepped(%s)", (_label, v) => {
    expect(stepped(v as never, 3)).toBe(UNKNOWN_FIGURE);
  });
});

describe("a real zero is still zero", () => {
  it("num", () => {
    expect(num(0)).toBe("0");
    expect(num("0")).toBe("0");
    expect(num(0)).not.toBe(UNKNOWN_FIGURE);
  });
  it("usd, which used to treat 0 as missing", () => {
    expect(usd(0)).toBe("$0.00");
    expect(usd("0")).toBe("$0.00");
  });
  it("pct", () => {
    expect(pct(0)).toBe("0.00%");
    // The same text the ticker shows for the same move.
    expect(pct(0)).toBe(tickerChange(0).text);
    expect(pct("-1.5")).toBe(tickerChange(-1.5).text);
  });
});

describe("a real figure is formatted as before", () => {
  it("num reads a padded or negative plain decimal", () => {
    expect(num(" 2.5 ")).toBe("2.5");
    expect(num("-3")).toBe("-3");
  });
  it("num groups thousands and keeps the requested places", () => {
    expect(num(1234.56789)).toBe("1,234.5679");
    expect(num("0.5")).toBe("0.5");
    expect(num(1.23456789, 6)).toBe("1.234568");
  });
  it("usd and pct", () => {
    expect(usd(12.5)).toBe("$12.50");
    expect(pct(-1.234)).toBe("-1.23%");
    expect(pct("2")).toBe("+2.00%");
  });
});

describe("a figure to its step's places (stepped)", () => {
  it("shows exactly the tick's or the lot's places, so a column lines up", () => {
    expect(stepped(1.02, 3)).toBe("1.020");
    expect(stepped("1.045", 3)).toBe("1.045");
    expect(stepped(" 1234.5 ", 2)).toBe("1,234.50");
  });
  it("keeps a real zero", () => {
    expect(stepped(0, 2)).toBe("0.00");
    expect(stepped("0", 3)).toBe("0.000");
  });
  it("keeps every digit of a decimal string, never rounding it through a float", () => {
    expect(stepped("123456789.123456789", 9)).toBe("123,456,789.123456789");
  });
  it("falls back to num when the places are not known", () => {
    expect(stepped("1234.56789", undefined)).toBe(num("1234.56789"));
    expect(stepped(1.5, -1)).toBe(num(1.5));
  });
});

it("shows a book cell at all 38 market places", () => {
  const price = "0." + "0".repeat(37) + "7";
  expect(stepped(price, 38)).toBe(price);
});
