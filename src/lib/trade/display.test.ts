import { describe, expect, it } from "vitest";

import { amountText } from "./display";

describe("amountText", () => {
  it("groups thousands and drops trailing zeros", () => {
    expect(amountText("1234567.5000", 2)).toBe("1,234,567.5");
    expect(amountText("100", 2)).toBe("100");
    expect(amountText("1000", 2)).toBe("1,000");
    expect(amountText("10.10", 4)).toBe("10.1");
  });

  it("rounds the way the sentence needs", () => {
    expect(amountText("12.3456", 2, "down")).toBe("12.34");
    expect(amountText("12.3412", 2, "up")).toBe("12.35");
    expect(amountText("12.345", 2, "nearest")).toBe("12.35");
  });

  it("never shows a nonzero amount as zero", () => {
    expect(amountText("0.0000001", 6)).toBe("<0.000001");
    expect(amountText("0", 6)).toBe("0");
  });

  it("shows nothing for nothing, never a fake zero", () => {
    expect(amountText(null, 2)).toBe("");
    expect(amountText("abc", 2)).toBe("");
  });
});

describe("displayPlaces", () => {
  it("shows cash-like coins like money and others to six places", async () => {
    const { displayPlaces } = await import("@/config/display");
    expect(displayPlaces("USDT", 6)).toBe(2);
    expect(displayPlaces("usdc", 6)).toBe(2);
    expect(displayPlaces("PDEX", 12)).toBe(6);
    expect(displayPlaces("XYZ", 3)).toBe(3);
  });
});

it("can display an actionable limit down to one unit at the backend's full precision", () => {
  const unit = `0.${"0".repeat(37)}1`;
  expect(amountText(unit, 38, "down")).toBe(unit);
});
