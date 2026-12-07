// SCALE, only the forms the venue's requests, leaves and ledger use (formats.md §0). Import-free.

export type Width = 1 | 2 | 4 | 8 | 16;

const MAX: Record<Width, bigint> = {
  1: 0xffn,
  2: 0xffffn,
  4: 0xffffffffn,
  8: (1n << 64n) - 1n,
  16: (1n << 128n) - 1n,
};

// formats.md §0: integers are little endian and fixed width.
export const uint = (value: bigint | number, width: Width): Uint8Array => {
  const n = typeof value === "bigint" ? value : Number.isSafeInteger(value) ? BigInt(value) : -1n;
  if (n < 0n || n > MAX[width]) {
    throw new RangeError(`${String(value)} does not fit an unsigned ${width * 8}-bit integer`);
  }
  const out = new Uint8Array(width);
  for (let i = 0, rest = n; i < width; i += 1, rest >>= 8n) out[i] = Number(rest & 0xffn);
  return out;
};

export const u8 = (value: bigint | number) => uint(value, 1);
export const u32 = (value: bigint | number) => uint(value, 4);
export const u64 = (value: bigint | number) => uint(value, 8);
export const u128 = (value: bigint | number) => uint(value, 16);

// formats.md §0: bool is one byte, 0x00 or 0x01.
export const bool = (value: boolean) => Uint8Array.of(value ? 1 : 0);

export const concat = (...parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
};

// formats.md §0: Option<T> is 0x00, or 0x01 followed by T.
export const option = <T>(value: T | null | undefined, encode: (value: T) => Uint8Array): Uint8Array =>
  value === null || value === undefined ? Uint8Array.of(0) : concat(Uint8Array.of(1), encode(value));

// formats.md §0: a Vec's length is a compact u32 in its shortest form, the low two bits naming it:
// one byte below 2^6, two below 2^14, four below 2^30, and 0x03 then four bytes up to 2^32 - 1.
const COMPACT_WIDTHS: Width[] = [1, 2, 4];
const COMPACT_FLOORS = [0, 2 ** 6, 2 ** 14, 2 ** 30];

// The mode is how many of the floors above zero the length reaches.
export const compact = (n: number): Uint8Array => {
  const mode = COMPACT_FLOORS.filter((floor) => floor > 0 && n >= floor).length;
  return mode < 3 ? uint(n * 4 + mode, COMPACT_WIDTHS[mode]) : concat(Uint8Array.of(3), uint(n, 4));
};

// formats.md §0: Vec<T> is its compact length, then each item in order.
export const vec = <T>(items: T[], encode: (item: T) => Uint8Array): Uint8Array =>
  concat(compact(items.length), ...items.map(encode));

// formats.md §6: decoding must consume the whole body, no more and no less.
export const reader = (bytes: Uint8Array) => {
  let at = 0;
  const take = (n: number): Uint8Array => {
    if (at + n > bytes.length) throw new RangeError(`needs ${n} bytes at ${at} of ${bytes.length}`);
    at += n;
    return bytes.subarray(at - n, at);
  };
  const uint = (width: Width): bigint => take(width).reduceRight((acc, byte) => (acc << 8n) | BigInt(byte), 0n);
  const compact = (): number => {
    const mode = (bytes[at] ?? 0) & 3;
    let value: number;
    if (mode < 3) value = Number(uint(COMPACT_WIDTHS[mode]) >> 2n);
    else if (take(1)[0] === 3) value = Number(uint(4));
    else throw new RangeError("the length is beyond a u32");
    if (value < COMPACT_FLOORS[mode]) throw new RangeError(`the length ${value} is not in its shortest form`);
    return value;
  };
  return {
    take,
    uint,
    compact,
    position: (): number => at,
    end: (): void => {
      if (at !== bytes.length) throw new RangeError(`${bytes.length - at} bytes left over`);
    },
  };
};

export type Reader = ReturnType<typeof reader>;
