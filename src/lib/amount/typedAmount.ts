/**
 * What a person typed into an amount field, as a plain decimal the rest of the
 * app accepts (amountFormat.ts), or null when it cannot be read as one amount.
 *
 * People write numbers the way their country does: "1,000.5", "1.000,5",
 * "1 000,5", "0,5". The strict amount check rejects separators on purpose
 * (amountFormat.ts says why), so the Simple view normalises first and keeps the
 * strict check behind it. The rules, in order:
 *
 *   - spaces (including the narrow no-break space) are grouping: dropped
 *   - both "." and "," present: the one that comes LAST is the decimal point
 *   - only commas: one comma not followed by exactly three digits, or after a
 *     zero, is a decimal point ("0,5", "12,25", "0,500"); otherwise commas are
 *     grouping ("1,000", "1,000,000")
 *   - only dots: as typed
 *
 * "1,000" stays one thousand, which is what an English reader means. A German
 * reader writing one point zero would write "1" or "1,0", which this reads as
 * a decimal. The Simple view shows the number back as read whenever it differs
 * from what was typed, so a wrong guess is visible before anything is sent.
 *
 * Import-free.
 */
const SPACES = /[\s  ]/g;

export const normaliseTypedAmount = (raw: string): string | null => {
  const s = raw.replace(SPACES, "");
  if (s === "") return "";
  let out: string;
  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  if (lastDot >= 0 && lastComma >= 0) {
    const decimal = lastDot > lastComma ? "." : ",";
    const grouping = decimal === "." ? "," : ".";
    out = s.split(grouping).join("").replace(decimal, ".");
  } else if (lastComma >= 0) {
    const parts = s.split(",");
    // "0,500" can only be a fraction: nobody groups the digits of zero.
    const oneDecimalComma = parts.length === 2 && (parts[1].length !== 3 || /^0*$/.test(parts[0]));
    out = oneDecimalComma ? `${parts[0]}.${parts[1]}` : parts.join("");
  } else {
    out = s;
  }
  return /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(out) ? out : null;
};
