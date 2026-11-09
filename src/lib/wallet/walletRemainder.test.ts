import { describe, expect, it } from "vitest";
import { walletRemainder } from "./walletRemainder";

const base = { isNative: true, amount: "1", decimals: 12, balance: "10", nativeBalance: "10", nativeDecimals: 12, fee: "0.0128" };
describe("the wallet remainder uses exact observations", () => {
  it("subtracts the native transfer and fee once; money kept as a reserve remains in the wallet", () => {
    expect(walletRemainder(base)).toEqual({ asset: "8.9872", native: "8.9872" });
    expect(walletRemainder({ ...base, amount: "9.9862" })).toEqual({ asset: "0.001", native: "0.001" });
  });
  it("subtracts a local coin only from that coin, and the fee only from the native coin", () => {
    expect(walletRemainder({ ...base, isNative: false, decimals: 6 })).toEqual({ asset: "9", native: "9.9872" });
    expect(walletRemainder({ ...base, isNative: false, amount: "10" })?.asset).toBe("0");
  });
  it("preserves large values and a single smallest unit", () => {
    expect(walletRemainder({ ...base, isNative: false, decimals: 6, balance: "9007199254740993.000001", amount: "9007199254740993" })?.asset).toBe("0.000001");
    expect(walletRemainder({ ...base, isNative: false, decimals: 38, balance: "1", amount: `0.${"9".repeat(38)}` })?.asset).toBe(`0.${"0".repeat(37)}1`);
  });
  it.each([null, undefined, "", "bad", "-1", "1e3", 10])("does not invent a balance from %s", balance => {
    expect(walletRemainder({ ...base, balance })?.asset).toBeNull();
    expect(walletRemainder({ ...base, isNative: false, nativeBalance: balance })?.native).toBeNull();
  });
  it.each([null, undefined, "", "bad", "-1", "0.0000000000001", 0.0128])("never treats an unknown or imprecise fee as zero: %s", fee => {
    expect(walletRemainder({ ...base, fee })).toEqual({ asset: null, native: null });
    expect(walletRemainder({ ...base, isNative: false, fee })).toEqual({ asset: "9", native: null });
  });
  it("accepts an observed zero fee and zero remainder without hiding them", () => {
    expect(walletRemainder({ ...base, amount: "10", fee: "0" })).toEqual({ asset: "0", native: "0" });
  });
  it("does not clamp a negative result to a misleading zero", () => {
    expect(walletRemainder({ ...base, amount: "10" })?.asset).toBeNull();
    expect(walletRemainder({ ...base, isNative: false, amount: "11", nativeBalance: "0" })).toEqual({ asset: null, native: null });
  });
  it.each(["", "bad", "0", "-1", "1e3", "1.0000000000001", (1n << 128n).toString()])("requires a valid exact positive transfer: %s", amount => {
    expect(walletRemainder({ ...base, amount })).toBeNull();
  });
  it("rejects unavailable or conflicting decimal metadata and out-of-range observations", () => {
    expect(walletRemainder({ ...base, decimals: undefined })).toBeNull();
    expect(walletRemainder({ ...base, nativeDecimals: 6 })).toBeNull();
    expect(walletRemainder({ ...base, balance: (1n << 128n).toString() })?.asset).toBeNull();
    expect(walletRemainder({ ...base, isNative: false, nativeDecimals: undefined })).toEqual({ asset: "9", native: null });
  });
});
