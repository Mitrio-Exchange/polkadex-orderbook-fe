/**
 * What clicking a row in the order book means.
 *
 * THE FEATURE IS SMALL. THE TRAP IS NOT.
 *
 * A book row renders its price through `num()`, which groups thousands and
 * rounds for legibility. Handing THAT string to the price input sends
 * "1,234.50" to the engine. The row must therefore display one value and fill
 * another, which is the same display-versus-wire separation the token rename
 * needed (learnings 1.9) - and it is easier to get wrong here, because the two
 * values are the same number and only differ in formatting.
 *
 * The second trap is narrower and is written down in learnings 7.2d: a number
 * that round-trips through JavaScript emits SCIENTIFIC NOTATION below 1e-6, and
 * `rust_decimal` on the engine side rejects it. A book on a low-priced pair
 * produces exactly those numbers.
 *
 * Import-free.
 */

/** A row as the orderbook hook supplies it: a tuple, or an object. */
export type BookRow = readonly unknown[] | { price?: unknown; amount?: unknown; qty?: unknown };

/* ------------------------------------------------------------------ */
/* Reading a row                                                       */
/* ------------------------------------------------------------------ */

const at = (row: BookRow, index: number, ...keys: string[]): unknown => {
  if (Array.isArray(row)) return row[index];
  const obj = row as Record<string, unknown>;
  for (const key of keys) {
    if (obj[key] !== undefined && obj[key] !== null) return obj[key];
  }
  return undefined;
};

export const rawPrice = (row: BookRow): unknown => at(row, 0, "price");
export const rawSize = (row: BookRow): unknown => at(row, 1, "amount", "qty");

/* ------------------------------------------------------------------ */
/* The value that goes into the form                                   */
/* ------------------------------------------------------------------ */

/**
 * A decimal string the order form and the engine will both accept, or null.
 *
 * NULL IS A REAL ANSWER AND IS THE POINT. A row whose price cannot be read is
 * not clickable, because the alternatives are worse: filling "0" puts a real
 * number in a price field, and filling "" silently wipes a price the user had
 * already typed. Learnings 7.5 - on a financial product, something that
 * resolves to nothing must resolve to NOTHING, not to a plausible value.
 *
 * A STRING INPUT IS RETURNED VERBATIM when it is a usable decimal. The engine
 * sent that string; re-parsing and re-printing it can only lose precision, and
 * the withdraw contract in learnings 7.2d is explicit that the user's own
 * string has to survive end to end.
 */
export const fillablePrice = (row: BookRow): string | null =>
  toPlainDecimal(rawPrice(row));

export const fillableSize = (row: BookRow): string | null =>
  toPlainDecimal(rawSize(row));

/**
 * A finite, non-negative decimal with no exponent, or null.
 *
 * Exported because the exponent rule is the part worth testing directly.
 */
export const toPlainDecimal = (value: unknown): string | null => {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") return null;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed <= 0) return null;
    // Already a plain decimal from the engine - hand it back untouched.
    if (!/[eE]/.test(trimmed)) return trimmed;
    // The engine sent exponent form. Convert, because the form's own validator
    // rejects it and so does the engine on the way back in.
    return withoutExponent(parsed);
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0) return null;
    return withoutExponent(value);
  }

  return null;
};

/**
 * A number as a plain decimal string.
 *
 * `String(0.0000001)` is `"1e-7"`. That is the shape `rust_decimal` rejects and
 * that a user pasting it back would not recognise as a price. `toFixed(20)` is
 * past the precision of a double, so the trailing zeros are noise and are cut.
 */
const withoutExponent = (n: number): string => {
  const plain = String(n);
  if (!/[eE]/.test(plain)) return plain;
  return n
    .toFixed(20)
    .replace(/(\.\d*?)0+$/, "$1")
    .replace(/\.$/, "");
};

/* ------------------------------------------------------------------ */
/* What a click does                                                   */
/* ------------------------------------------------------------------ */

export type OrderType = "LIMIT" | "MARKET";

export type FillIntent = {
  /** The value for the price field. */
  price: string;
  /**
   * The type the form must be in for that price to mean anything.
   *
   * ALWAYS LIMIT, AND THIS IS THE HALF THAT WOULD HAVE BEEN FORGOTTEN. A market
   * order ignores price entirely - the Pro form does not even render the field
   * on MARKET. So a click while MARKET is selected would set a value nobody can
   * see, on a control nobody is looking at, and the feature would read as doing
   * nothing: the 5.8a defect, reported twice in OFE before anyone traced it.
   *
   * Switching type is a VISIBLE change, which is what makes it acceptable to do
   * on the user's behalf. Nothing here touches side or amount - see below.
   */
  type: OrderType;
  /** True when the click also changed the order type, so the UI can say so. */
  switchedType: boolean;
};

/**
 * The intent behind a click, or null when the row cannot produce one.
 *
 * WHAT THIS DELIBERATELY DOES NOT DO.
 *
 * It does not set the SIDE. Clicking an ask is how you would buy and clicking a
 * bid is how you would sell, so flipping side looks helpful - but a user
 * clicking a row to read its price would find Buy had become Sell, and the next
 * thing they press is the submit button. A trading screen should not silently
 * change which direction a user is trading.
 *
 * It does not set the AMOUNT either. Filling both fields means one stray click
 * leaves a COMPLETE order on screen, one press from being sent. Price alone
 * leaves the order deliberately incomplete until the user says how much, which
 * keeps the size their decision. `fillableSize` exists for a caller that wants
 * the other behaviour behind an explicit control; nothing uses it yet.
 */
export const fillIntent = (
  row: BookRow,
  currentType: OrderType
): FillIntent | null => {
  const price = fillablePrice(row);
  if (price === null) return null;
  return { price, type: "LIMIT", switchedType: currentType !== "LIMIT" };
};

/**
 * The accessible name for a clickable row.
 *
 * A row reading "0.42 1,500" to a screen reader says nothing about what
 * pressing it does. The label names the action and the value, in that order,
 * because that is the order a user needs them.
 */
export const fillLabel = (
  row: BookRow,
  tone: "up" | "down",
  quoteTicker?: string | null
): string => {
  const price = fillablePrice(row);
  if (price === null) return "Price unavailable";
  const unit = quoteTicker ? ` ${quoteTicker}` : "";
  const level = tone === "up" ? "bid" : "ask";
  return `Use ${level} price ${price}${unit}`;
};
