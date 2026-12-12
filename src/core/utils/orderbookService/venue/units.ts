// Exact conversions between the venue's integers and the decimals a person reads: amounts are u128
// smallest units and a price is quote units per lot of base (api.md §2). Import-free.

export type Scale = {
  lot: bigint;
  tick: bigint;
  baseDecimals: number;
  quoteDecimals: number;
};

export const pow10 = (n: number): bigint => 10n ** BigInt(n);

// A decimal as written ("12", "12.5", ".5", "12."), as digits over a power of ten; trailing zeros
// of the fraction carry no precision and are dropped.
export const parseDecimal = (text: string): { digits: bigint; scale: number } | null => {
  const m = /^(\d*)(?:\.(\d*))?$/.exec(text.trim());
  if (!m || (!m[1] && !m[2])) return null;
  const fraction = (m[2] ?? "").replace(/0+$/, "");
  return { digits: BigInt(`${m[1] || "0"}${fraction}`), scale: fraction.length };
};

// A number as the shortest text that reads back as it, never in exponent form (String(1e-7) is "1e-7").
export const numberText = (n: number): string | null => {
  if (!Number.isFinite(n) || n < 0) return null;
  const [mantissa, exponent] = String(n).split("e");
  if (exponent === undefined) return mantissa;
  const [whole, fraction = ""] = mantissa.split(".");
  const digits = whole + fraction;
  const point = whole.length + Number(exponent);
  if (point <= 0) return `0.${"0".repeat(-point)}${digits}`;
  if (point >= digits.length) return digits + "0".repeat(point - digits.length);
  return `${digits.slice(0, point)}.${digits.slice(point)}`;
};

// num / den as decimal text, cut (never rounded) after maxScale places, trailing zeros dropped.
export const ratioText = (num: bigint, den: bigint, maxScale = 18): string => {
  let rest = num % den;
  let fraction = "";
  for (let i = 0; i < maxScale && rest !== 0n; i += 1) {
    rest *= 10n;
    fraction += (rest / den).toString();
    rest %= den;
  }
  fraction = fraction.replace(/0+$/, "");
  return fraction ? `${num / den}.${fraction}` : `${num / den}`;
};

// Smallest units as decimal text: 1500000 with 6 decimals is "1.5".
export const unitsText = (units: bigint | string, decimals: number): string =>
  ratioText(BigInt(units), pow10(decimals), decimals);

// Decimal text as smallest units, or null when it is not a decimal or is finer than one unit.
export const textUnits = (text: string, decimals: number): bigint | null => {
  const d = parseDecimal(text);
  return d && d.scale <= decimals ? d.digits * pow10(decimals - d.scale) : null;
};

// A price per lot as a price per whole base token, in quote tokens.
export const priceText = (perLot: bigint | string, s: Scale): string =>
  ratioText(BigInt(perLot) * pow10(s.baseDecimals), s.lot * pow10(s.quoteDecimals), 38);

// A price per whole base token as a price per lot, or null when no whole number of quote units is it.
export const perLotPrice = (text: string, s: Scale): bigint | null => {
  const d = parseDecimal(text);
  if (!d) return null;
  const num = d.digits * s.lot * pow10(s.quoteDecimals);
  const den = pow10(d.scale + s.baseDecimals);
  return num % den === 0n ? num / den : null;
};

// Lots as base tokens.
export const lotsText = (lots: bigint | string, s: Scale): string => unitsText(BigInt(lots) * s.lot, s.baseDecimals);

// An amount as whole smallest units, cut (never rounded up) to the asset's decimals: a Max computed
// in floating point may carry more places than the asset has, and one unit over the balance fails.
export const floorUnits = (amount: number | string, decimals: number): bigint | null => {
  const text = typeof amount === "number" ? numberText(amount) : amount.trim();
  // Check the entire input before dropping any digits beyond the coin precision.
  if (text === null || !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  const units = textUnits(fraction ? `${whole}.${fraction.slice(0, decimals)}` : whole, decimals);
  return units !== null && units < (1n << 128n) ? units : null;
};
