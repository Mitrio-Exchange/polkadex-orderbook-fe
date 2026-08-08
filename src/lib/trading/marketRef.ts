/**
 * A market reference can be a string OR the whole market object. Normalise it.
 *
 * WHY THIS EXISTS
 * An order's `market` field is the market OBJECT, not its id. Two things
 * followed from nobody knowing that:
 *
 * 1. `<span>{o.market}</span>` rendered an object as a React child, which
 *    throws and - before the error boundary - blanked the whole app. That was
 *    the "Pro tab shows a black page" bug.
 * 2. The cancel button I built on top of those rows passed the same object into
 *    a function expecting `"BASE-QUOTE"`. It returned null, the button reported
 *    "could not identify this order's market", and cancel was **permanently
 *    disabled** - a feature that shipped and never worked once.
 *
 * The second is the more instructive failure: the type was `any`, so nothing
 * complained, and my tests all passed because they fed the function strings.
 * A test that only ever supplies the shape you expected proves nothing about
 * the shape you get.
 *
 * Import-free, so it can be tested without React.
 */

export type MarketRef =
  | string
  | { id?: string | null; name?: string | null }
  | null
  | undefined;

/**
 * The id, for machinery - lookups, cancel arguments, routes.
 *
 * Returns null rather than a guess. A cancel sent to a market we could not
 * identify is worse than a cancel that refuses to fire.
 */
export const marketId = (ref: MarketRef): string | null => {
  if (typeof ref === "string") return ref.trim() || null;
  if (ref && typeof ref === "object" && typeof ref.id === "string") {
    return ref.id.trim() || null;
  }
  return null;
};

/**
 * The label, for humans.
 *
 * Prefers `name` ("PDEX/USDT") over `id` ("PDEX-2") because the id is an
 * internal identifier and the name is what a trader recognises. Falls back
 * through id to the caller's fallback, and finally to an em-dash-free "-" so a
 * cell is never blank and NEVER an object.
 */
export const marketLabel = (ref: MarketRef, fallback = ""): string => {
  if (typeof ref === "string") return ref.trim() || fallback || "-";

  if (ref && typeof ref === "object") {
    if (typeof ref.name === "string" && ref.name.trim()) return ref.name.trim();
    if (typeof ref.id === "string" && ref.id.trim()) return ref.id.trim();
  }

  return fallback || "-";
};

/**
 * True when a value would throw if handed to React as a child.
 *
 * Exists so a test can assert the property directly rather than by rendering
 * and catching, and so a future row renderer can guard cheaply.
 */
export const isUnrenderable = (value: unknown): boolean =>
  typeof value === "object" && value !== null;
