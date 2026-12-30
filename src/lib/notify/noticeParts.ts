// Notices contain prose, not parsed numbers. Only offer breaks on standalone
// amounts before a ticker or the "of" in a partial fill. Slice the original
// so copying preserves every separator, sign and decimal place.
export function noticeParts(text: string): string[] {
  // Use the position of the unit in fill, request and transfer notices.
  // Symbols come from the chain and need not contain capital letters.
  const amount = /(?:^|\s)[+-]?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(?=\s+(?:of\s+\d|\S+(?:$|\s+(?:at|for|traded|is|was)\b)))/g;
  const parts: string[] = [];
  let start = 0;
  function split(at: number) {
    parts.push(text.slice(start, at));
    start = at;
  }
  for (const match of text.matchAll(amount)) {
    const [token, integer, fraction] = match;
    const end = match.index + token.length;
    const point = fraction ? end - fraction.length - 1 : end;
    const first = point - integer.length;
    // Count back from the decimal point. Leave existing commas with
    // their preceding digits and keep short decimals like 1.20 intact.
    if (integer.includes(",")) {
      for (const comma of integer.matchAll(/,/g)) split(first + comma.index + 1);
    } else {
      for (let i = first + (integer.length % 3 || 3); i < point; i += 3) split(i);
    }
    if (fraction && integer.length + 1 + fraction.length > 5) {
      for (let i = point + 1; i < end; i += 3) split(i);
    }
  }
  parts.push(text.slice(start));
  return parts;
}
