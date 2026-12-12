import { MARKET_SWITCH } from "@/copy/marketSwitch";

/**
 * Reading the favourite-markets list out of localStorage without trusting it.
 *
 * WHY THIS EXISTS
 * `LOCAL_STORE.getFavoriteMarkets()` did `JSON.parse(localStorage.getItem(key))`
 * with no guard. Two failures follow from that, and both land in the PROFILE
 * PROVIDER, which sits near the root of the tree:
 *
 *   1. A corrupt or truncated value throws a SyntaxError during provider init.
 *      Nothing catches it, so the app does not render - and the user cannot fix
 *      it, because the bad value is in their own browser and there is no screen
 *      left to clear it from.
 *   2. Valid JSON of the wrong SHAPE passes silently. `JSON.parse('"PDEX-2"')`
 *      is the string "PDEX-2", and `"PDEX-2".includes("PDEX")` is true - so a
 *      string masquerades as a list and marks the wrong markets as favourites.
 *      Worse, the toggle then spreads it: `[...someString]` yields one entry per
 *      CHARACTER, and writes that back.
 *
 * Neither needs the user to have done anything strange. A half-written value
 * from a tab closed mid-write is enough, and localStorage survives everything
 * short of clearing site data.
 *
 * The rule this follows is the one this codebase keeps relearning: at a boundary
 * where you did not produce the value, the type annotation is documentation, not
 * enforcement (learnings 8.0). Parse to a known shape or return the empty case.
 */

/**
 * A stored favourites list, or `[]` for anything that is not one.
 *
 * Empty is the right failure mode here: a user who loses their stars re-stars a
 * market in one click, whereas a user whose app will not boot has no recourse.
 * Never throws, for the same reason.
 */
export const parseFavourites = (raw: string | null | undefined): string[] => {
  if (typeof raw !== "string" || raw.length === 0) return [];

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    // Truncated or corrupt. Not worth reporting: it is recoverable, silent, and
    // the next write repairs it.
    return [];
  }

  if (!Array.isArray(value)) return [];

  // Keep only usable ids. A null or a number in the list would survive
  // `includes` comparisons and then be written back, so the list degrades a
  // little further on every toggle.
  return value.filter((v): v is string => typeof v === "string" && v.length > 0);
};

/**
 * Add or remove one market.
 *
 * Mirrors what the profile provider already does, extracted so it can be tested
 * without a React tree and so the "push" name stops implying it only adds.
 */
export const toggleFavourite = (current: readonly string[], market: string): string[] => {
  if (!market) return [...current];
  return current.includes(market)
    ? current.filter((m) => m !== market)
    : [...current, market];
};

/** What the star should announce, which is the action and not the state. */
export const favouriteLabel = (isFavourite: boolean, market: string): string =>
  isFavourite ? MARKET_SWITCH.removeFavourite(market) : MARKET_SWITCH.addFavourite(market);
