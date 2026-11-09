import { describe, expect, it } from "vitest";
import { exactCapacity, balanceText } from "./exactCapacity";

const base = { isNative: true, source: "10", native: "10", fee: "0.0128", reserve: "0.001", fromWallet: true };
describe("exact transfer limits", () => {
  it("keeps the fee and chain reserve without losing the last unit", () => {
    expect(exactCapacity({ ...base, source: "10.000000000001" })).toEqual({ max: "9.986200000001", blocked: null });
  });
  it("preserves a large local coin balance exactly", () => {
    expect(exactCapacity({ ...base, isNative: false, source: "9007199254740993.000001" }).max).toBe("9007199254740993.000001");
  });
  it("keeps a single unit in a coin with 38 decimal places", () => {
    const source = `0.${"0".repeat(37)}1`;
    expect(exactCapacity({ ...base, isNative: false, source }).max).toBe(source);
  });
  it.each([
    [{ native: "0.012799999999" }, "fee"],
    [{ source: "0.0138" }, "reserve"],
    [{ source: "0" }, "empty"],
    [{ fee: null, source: "0.001" }, "reserve"],
  ] as const)("names the constraint that binds: %o", (change, blocked) => {
    expect(exactCapacity({ ...base, ...change }).blocked).toBe(blocked);
  });
  it.each([null, "", "bad", "-1", "1e3", "NaN"])("never invents a fee for %s", (fee) => {
    expect(exactCapacity({ ...base, fee })).toEqual({ max: null, blocked: null });
  });
  it("allows the known local balance when the fee is unknown", () => {
    expect(exactCapacity({ ...base, isNative: false, fee: null }).max).toBe("10");
  });
  it("does not invent a reserve before metadata arrives", () => {
    expect(exactCapacity({ ...base, reserve: null }).max).toBeNull();
  });
  it("charges no deposit fee or wallet reserve to a withdrawal request", () => {
    expect(exactCapacity({ ...base, fromWallet: false, native: "0", fee: "999", reserve: "999" })).toEqual({ max: "10", blocked: null });
  });
  it("unknown balances are neither zero nor an invented maximum", () => {
    expect(exactCapacity({ ...base, source: null })).toEqual({ max: null, blocked: null });
  });
  it("accepts only bounded exact balance text", () => {
    expect(balanceText("0001.000001")).toBe("1.000001");
    for (const bad of [undefined, null, 1, "", "-1", "1e8", "1".repeat(101), `0.${"0".repeat(38)}1`]) expect(balanceText(bad)).toBeNull();
  });
});
