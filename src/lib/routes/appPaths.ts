import { TRADE, WALLET } from "./wallet";
import { LEGAL_ROUTES } from "./legal";

/**
 * The paths App.tsx registers, as data.
 *
 * App.tsx builds its <Route> elements from the same modules (WALLET, TRADE,
 * LEGAL), so this list and the router agree for those. The two literal routes
 * App.tsx types itself (`/swap`, `/faucet`) are listed here by hand; when a
 * route is added to App.tsx it must be added here too, or links to it are
 * treated as dead. Redirect-only paths (LEGACY_ROUTES and `/trading`) are
 * deliberately absent: a link should name where it lands.
 *
 * Import-free apart from the route modules.
 */
export const HELP_PATH = "/help";
export const EXIT_PATH = "/exit";
export const DEMO_PATH = "/demo";

export const APP_PATHS: readonly string[] = [
  "/",
  DEMO_PATH,
  HELP_PATH,
  EXIT_PATH,
  TRADE.markets,
  ...Object.values(WALLET),
  "/swap",
  "/faucet",
  ...LEGAL_ROUTES,
];

/** Whether a pathname (no query) is a page the app renders. `/trading/:id` is the one pattern. */
export const isAppPath = (pathname: string): boolean =>
  APP_PATHS.includes(pathname) || /^\/trading\/[^/]+$/.test(pathname);
