// SCALE, only the forms the venue's requests and leaves use (formats.md §0). Import-free.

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

// formats.md §6: decoding must consume the whole body, no more and no less.
export const reader = (bytes: Uint8Array) => {
  let at = 0;
  const take = (n: number): Uint8Array => {
    if (at + n > bytes.length) throw new RangeError(`needs ${n} bytes at ${at} of ${bytes.length}`);
    at += n;
    return bytes.subarray(at - n, at);
  };
  return {
    take,
    uint: (width: Width): bigint => take(width).reduceRight((acc, byte) => (acc << 8n) | BigInt(byte), 0n),
    end: (): void => {
      if (at !== bytes.length) throw new RangeError(`${bytes.length - at} bytes left over`);
    },
  };
};
