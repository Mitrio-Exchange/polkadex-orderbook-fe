import { TRADE } from "@/lib/routes/wallet";

/**
 * Where the connect flow ends.
 *
 * It always ended on the configured landing market, so someone who opened a
 * market, typed an amount and connected was moved to a different market and
 * lost what they typed (review 2026-11-18, 3.1 C5). The same was true from any
 * other page: connecting on Add funds or Markets threw the user onto a trade
 * screen they had not asked for.
 *
 * Returns null for "stay where you are", which is every page the app renders.
 * The page (and its draft, which survives a first connect) is already the right
 * place, and navigating to the same path would add a history entry the back
 * button then has to step through. Only the bare redirect paths (`/` and
 * `/trading`), which are never a place the user chose, go to the landing
 * market.
 *
 * Import-free apart from the route table, so it is testable without a router.
 */
const NOWHERE = new Set(["", "/", "/trading", "/trading/"]);

export const afterConnectPath = (pathname: string, landingMarket: string): string | null =>
  NOWHERE.has(pathname) ? TRADE.trading(landingMarket) : null;

/**
 * The market whose quote coin a new device is set up for (decision D7, story
 * A3): the one in the trade page's address, else the landing market. Returns
 * the address's market text as typed; the caller looks it up in the market
 * list and says "not known" when it is not there.
 */
export const originMarket = (pathname: string, landingMarket: string): string => {
  const match = /^\/trading\/([^/]+)\/?$/i.exec(pathname);
  if (!match) return landingMarket;
  try { return decodeURIComponent(match[1]); } catch { return match[1]; }
};
