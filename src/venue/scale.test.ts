// @vitest-environment node
import { describe, expect, it } from "vitest";

import { bool, concat, option, reader, u128, u32, u64, u8, uint } from "./scale";

const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString("hex");

describe("fixed-width integers (formats.md §0)", () => {
  it("are little endian at every width", () => {
    expect(hex(u8(0xab))).toBe("ab");
    expect(hex(uint(0x0102, 2))).toBe("0201");
    expect(hex(u32(1))).toBe("01000000");
    expect(hex(u64(1700000000000))).toBe("0068e5cf8b010000");
    expect(hex(u128(1000))).toBe("e8030000000000000000000000000000");
  });

  it("take the largest value of each width and refuse one more", () => {
    expect(hex(u64((1n << 64n) - 1n))).toBe("ff".repeat(8));
    expect(hex(u128((1n << 128n) - 1n))).toBe("ff".repeat(16));
    expect(() => u8(256)).toThrow(RangeError);
    expect(() => u32(2 ** 32)).toThrow(RangeError);
    expect(() => u64(1n << 64n)).toThrow(RangeError);
    expect(() => u128(1n << 128n)).toThrow(RangeError);
  });

  it("refuse what is not a whole number a double holds exactly", () => {
    for (const value of [-1, 1.5, Number.NaN, 2 ** 53, -1n]) expect(() => u64(value)).toThrow(RangeError);
  });
});

describe("bool, Option and concatenation (formats.md §0)", () => {
  it("encode as one byte, a tag, and the parts in order", () => {
    expect(hex(bool(false))).toBe("00");
    expect(hex(bool(true))).toBe("01");
    expect(hex(option(null, u64))).toBe("00");
    expect(hex(option(undefined, u64))).toBe("00");
    expect(hex(option(7, u64))).toBe("010700000000000000");
    expect(hex(option(0, u64))).toBe("010000000000000000");
    expect(hex(concat(u8(1), new Uint8Array(0), u8(2)))).toBe("0102");
  });
});

describe("the reader (formats.md §6)", () => {
  it("reads little endian and ends exactly at the last byte", () => {
    const r = reader(Uint8Array.from([0x2a, 0, 0, 0, 0xff, 0x01]));
    expect(r.uint(4)).toBe(42n);
    expect(Array.from(r.take(2))).toEqual([0xff, 0x01]);
    expect(() => r.end()).not.toThrow();
  });

  it("refuses to run past the end, and refuses bytes left over", () => {
    expect(() => reader(Uint8Array.from([1, 2])).uint(4)).toThrow(RangeError);
    const r = reader(Uint8Array.from([1, 2, 3]));
    r.uint(1);
    expect(() => r.end()).toThrow(/2 bytes left over/);
  });
});
