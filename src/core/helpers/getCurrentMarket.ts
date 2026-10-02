import { Market } from "../utils/orderbookService/types";

const normalise = (value: string): string =>
  value.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();

/**
 * The market a URL or id names, or undefined. EXACT matches only.
 *
 * This used to match names by SUBSTRING and fall back to `markets[0]`:
 *
 *   - "ETHUSDT" matched "WETH/USDT", because "wethusdt" includes "ethusdt".
 *     Same for BTC/WBTC and any ticker that is a suffix of another.
 *   - a link to a market that does not exist - a typo, a delisted pair, an old
 *     bookmark - silently opened the FIRST market in the list, fully tradeable,
 *     under a URL naming a different one. The Trade page's "We could not find
 *     the market" state could never appear, because this never said "none".
 *
 * Trading the wrong market because a link was stale is the worst outcome a
 * market lookup can have, so "not found" is now an answer, and every caller
 * already handles it (the Trade page shows the message; the subscriptions
 * simply do not start).
 *
 * Accepts either a market id ("PDEX-1") or a name in any punctuation
 * ("PDEXUSDT", "PDEX/USDT", "pdex-usdt"). Id first, because ids are unique by
 * construction.
 */
export const getCurrentMarket = (
  markets: Market[],
  wanted: string | null
): Market | undefined => {
  if (!markets?.length || !wanted) return undefined;
  const byId = markets.find((m) => m.id === wanted);
  if (byId) return byId;
  const key = normalise(wanted);
  if (!key) return undefined;
  return markets.find((m) => typeof m.name === "string" && normalise(m.name) === key);
};
