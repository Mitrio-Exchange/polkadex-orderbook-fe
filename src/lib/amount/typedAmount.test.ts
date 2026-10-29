import { describe, expect, it } from "vitest";

import { normaliseTypedAmount } from "./typedAmount";

describe("normaliseTypedAmount", () => {
  it.each([
    ["100", "100"],
    [".5", ".5"],
    ["12.", "12."],
    ["1,000", "1000"],
    ["1,000,000", "1000000"],
    ["1,000.5", "1000.5"],
    ["1.000,5", "1000.5"],
    ["1 000,5", "1000.5"],
    ["1 000.25", "1000.25"],
    ["0,5", "0.5"],
    ["0,500", "0.500"],
    [",500", ".500"],
    ["12,25", "12.25"],
    ["", ""],
    ["   ", ""],
  ])("reads %j as %j", (raw, read) => {
    expect(normaliseTypedAmount(raw)).toBe(read);
  });

  it.each(["abc", "1e5", "-3", "1.2.3", "1,2,3.4.5", "$100", "１２"])("refuses %j rather than guessing", (raw) => {
    expect(normaliseTypedAmount(raw)).toBeNull();
  });
});
