/**
 * Render a ticker figure without inventing one.
 *
 * WHY THIS EXISTS
 * A screenshot of /trading/PDEXUSDT showed `Last 0`, `24h 0.00%` and
 * `24h Volume 0` sitting directly above an order book with live orders in it
 * and three recent trades. The market was plainly not worthless - the numbers
 * were simply missing, and `num()` renders a missing number as "0":
 *
 *   if (n === undefined || n === null || Number.isNaN(n)) return "0";
 *
 * So "we have no ticker for this market" and "this market last traded at zero"
 * produce identical pixels. The user read the screen as empty, which was the
 * correct reading of what it said and the wrong description of the backend.
 *
 * This is the same defect as source gas rendering as `0` in the bridge fee
 * panel, and the same rule as rule 3 for lists: NEVER RENDER AN UNKNOWN AS A
 * VALUE. Zero is a measurement. Absent is not.
 *
 * `num()` in lib/format.ts now uses the same rule (review 2026-11-18, 3.4 U1):
 * it was left alone here at first, and kept rendering missing figures as "0" in
 * History, the Pro book and open orders until that review.
 */
import BigNumber from "bignumber.js";
import { canonicalAmountText } from "@/lib/amount/amountFormat";

/**
 * A plain hyphen, not an em or en dash - both are banned repo-wide, and the
 * ASCII hyphen also survives a monospace column and a copy-paste into a
 * spreadsheet, which the typographic dashes do not.
 */
export const UNKNOWN_FIGURE = "-";

export type TickerTone = "up" | "down" | "flat" | "unknown";

/**
 * Absent means: never supplied, or supplied as something that is not a number.
 *
 * The GraphQL layer returns numeric fields as strings, and an empty string
 * parses to NaN rather than throwing - so `""` has to land here, not on zero.
 */
type TickerValue = number | string | null | undefined;

function unsignedValue(v: TickerValue) {
  if (typeof v === "string" && v.length <= 100) return canonicalAmountText(v);
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null;
}

// A change can have either sign. Prices and volumes cannot.
export const isAbsent = (v: TickerValue): boolean => {
  if (typeof v === "number") return !Number.isFinite(v);
  return typeof v !== "string" || unsignedValue(v.replace(/^[+-]/, "")) === null;
};

/**
 * A price or volume. Returns the hyphen when there is nothing to report, and a
 * real "0" when zero is the actual measurement - a market with no trades in the
 * last 24 hours really does have zero volume, and saying so is not a bug.
 */
export const tickerNumber = (
  v: number | string | null | undefined,
  dp?: number
): string => {
  // Preserve the venue decimal string. Only explicit display caps (such as volume) round.
  const value = unsignedValue(v);
  if (value === null) return UNKNOWN_FIGURE;
  const figure = new BigNumber(value);
  return (dp === undefined ? figure : figure.decimalPlaces(dp, BigNumber.ROUND_HALF_UP)).toFormat();
};

/**
 * The 24h change, with the colour that goes with it.
 *
 * The tone is returned ALONGSIDE the text on purpose. The call site used to do
 * this:
 *
 *   tone={market?.price_change_percent_num >= 0 ? "up" : "down"}
 *
 * and `undefined >= 0` is false, so a market with no ticker data was painted
 * red - a downward move the app had no evidence for. Colour is an assertion
 * too, and it needs the same fourth state the text has.
 */
export const tickerChange = (
  v: number | string | null | undefined
): { text: string; tone: TickerTone } => {
  if (isAbsent(v)) return { text: UNKNOWN_FIGURE, tone: "unknown" };
  const n = Number(v);
  // Exactly flat is its own tone: green on a 0.00% move implies a rise that did
  // not happen, and the neutral colour reads as "unchanged", which is true.
  const tone: TickerTone = n > 0 ? "up" : n < 0 ? "down" : "flat";
  return { text: `${n > 0 ? "+" : ""}${n.toFixed(2)}%`, tone };
};

/**
 * Whether the market bar as a whole has anything to say.
 *
 * Used to show one honest line rather than three hyphens in a row - three
 * blanks side by side look like a broken layout, whereas a single sentence
 * looks like an answer.
 */
export const hasTickerData = (market: {
  last?: number | string | null;
  volume?: number | string | null;
  price_change_percent_num?: number | string | null;
} | null | undefined): boolean => {
  if (!market) return false;
  return (
    unsignedValue(market.last) !== null ||
    unsignedValue(market.volume) !== null ||
    !isAbsent(market.price_change_percent_num)
  );
};

/**
 * Whether any market has a 24-hour figure to show (issue #52).
 *
 * The venue's ticker carries the bid, the ask and the last fill and nothing over
 * 24 hours, so on the testnet every market's change and volume were a hyphen: a
 * trading bar and a markets table of blanks. When NO market has either figure,
 * the screens leave the 24-hour cells out and say once why. When any market has
 * one, the cells come back and only a market without it shows the hyphen. Zero
 * counts as a figure: no trades in a day is a measurement. The last price is not
 * a 24-hour figure and plays no part.
 */
export const dayFiguresShown = (
  markets: ReadonlyArray<{
    volume?: number | string | null;
    price_change_percent_num?: number | string | null;
  }> | null | undefined
): boolean =>
  !!markets?.some((m) => unsignedValue(m.volume) !== null || !isAbsent(m.price_change_percent_num));

/**
 * What the screens may say about 24-hour figures (issue #52).
 *
 * "none" is a claim about the venue, so it needs evidence: tickers were read and
 * none carried a figure. Before the first tickers arrive, or after every read
 * failed, nothing was read: saying "none" then would flash the sentence on each
 * page load of a venue that does serve figures, or be "No results" for a failed
 * read (CLAUDE.md). The screens then show neither the cells nor the sentence.
 */
export type DayFiguresState = "shown" | "none" | "unknown";
export const dayFiguresState = ({ markets, tickersRead }: {
  markets: Parameters<typeof dayFiguresShown>[0];
  tickersRead: number;
}): DayFiguresState => {
  if (dayFiguresShown(markets)) return "shown";
  return tickersRead > 0 ? "none" : "unknown";
};

/**
 * The colour class for one recent trade, from its `price_change`.
 *
 * The Pro panel used `(t.price_change ?? 0) < 0 ? down : up`, so a trade with
 * no `price_change` was painted green, a rise nobody measured (review
 * 2026-11-18, 3.4 U3). The same bug the ticker had, fixed the same way: an
 * unknown or flat change takes the neutral text colour.
 */
export const tradeToneClass = (priceChange: number | string | null | undefined): string => {
  const { tone } = tickerChange(priceChange);
  return tone === "up" ? "text-up" : tone === "down" ? "text-down" : "text-text";
};
