import { TERMS, inSentence } from "./terms";

/**
 * The market switcher in the trading bar (review 2026-11-18, 3.1 C4).
 *
 * It listed one option, the current market, so it could not switch anything.
 * When the market list cannot be read it keeps the current market and says
 * why there is nothing else to pick.
 */
export const MARKET_SWITCH = {
  /** The heading a screen reader finds; the selector is the visible title. */
  heading: (pair?: string) => (pair ? `Trade ${pair}` : "Trade"),
  label: "Choose a market",
  find: "Find a market",
  search: "Search by name or symbol",
  favourites: "Favourites only",
  addFavourite: (pair: string) => `Add ${pair} to favourites`,
  removeFavourite: (pair: string) => `Remove ${pair} from favourites`,
  noMatch: "No markets match.",
  loading: "Finding more markets...",
  failed: `We could not load the list of ${inSentence(TERMS.markets)}.`,
  retry: "Retry market list",
  retryHint: "Check your connection and retry the list.",
  browse: `Browse ${inSentence(TERMS.markets)}`,
  lookupFailed: "We could not check this market. Check your connection and try again.",
  unavailable: (id: string) =>
    `We could not find the market "${id}". It may have been delisted. Check the link or browse ${inSentence(TERMS.markets)}.`,
  none: "No other markets are listed.",
} as const;
