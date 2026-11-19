/**
 * The market switcher in the trading bar (review 2026-11-18, 3.1 C4).
 *
 * It listed one option, the current market, so it could not switch anything.
 * When the market list cannot be read it keeps the current market and says
 * why there is nothing else to pick.
 */
export const MARKET_SWITCH = {
  label: "Choose a market",
  loading: "Finding more markets...",
  failed: "We could not load other markets. You are still on this one.",
  none: "No other markets are listed.",
} as const;
