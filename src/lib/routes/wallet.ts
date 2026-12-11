/**
 * Where money lives in the URL.
 *
 * WHY ROUTES AND NOT BUTTONS
 * Routes are the information architecture; buttons follow from them. Everything
 * that moves funds is now one destination with real sub-routes, so each action
 * is a URL you can bookmark, send to support, reload without losing state, and
 * leave with the browser back button. See `docs/FUNDS-UX-PROPOSAL.md` section 2.
 *
 * WHY A MODULE AND NOT STRING LITERALS
 * There were ten hardcoded `/deposit` and `/balances` strings across six files.
 * Moving them by hand is how one gets missed and becomes a dead link - which is
 * exactly the defect this app already shipped once (E13-S1, the dead Home link).
 * A typo here is a compile error; a typo in a string literal is a 404 a user
 * finds.
 *
 * WHY THE REDIRECTS ARE PART OF THE SAME MODULE
 * Links to the old paths were shared during the testnet programme. A restructure
 * that breaks them trades one dead end for several, and section 5.2 of the UX
 * learnings is explicit that a broken link is worse than a missing one - someone
 * with a real problem clicks it and concludes the product is unmaintained.
 *
 * Import-free so the map and the redirects are testable without a router.
 */

export const WALLET = {
  root: "/wallet",
  deposit: "/wallet/deposit",
  withdraw: "/wallet/send",
  transfer: "/wallet/transfer",
  bridge: "/wallet/bridge",
  activity: "/wallet/activity",
  accounts: "/wallet/accounts",
} as const;

export const TRADE = {
  markets: "/markets",
  trading: (id: string) => `/trading/${id}`,
  buy: (id: string) => `/trading/${encodeURIComponent(id)}?view=simple`,
} as const;

/**
 * Old path -> new path.
 *
 * `/balances` folds into the overview rather than keeping its own route: the
 * whole point of the new `/wallet` is that both balances are on one screen, so a
 * separate balances page would be a second answer to the same question.
 */
export const LEGACY_ROUTES: Record<string, string> = {
  "/deposit": WALLET.deposit,
  "/withdraw": WALLET.withdraw,
  "/wallet/withdraw": WALLET.withdraw,
  "/transfer": WALLET.transfer,
  "/bridge": WALLET.bridge,
  "/balances": WALLET.root,
  "/activity": WALLET.activity,
  "/history": WALLET.activity,
};

/**
 * Resolve an old path to its replacement, preserving the query string.
 *
 * The query string matters: pre-selection travels in it
 * (`?asset=USDT`, `?direction=to-trading`), so dropping it on redirect would
 * silently discard the user's choice and land them on a blank form. That is the
 * kind of loss nobody reports, because it looks like the app simply asking again.
 */
export const resolveLegacyRoute = (path: string): string | null => {
  if (!path) return null;

  const [pathname, query] = path.split("?");
  // Tolerate a trailing slash: "/deposit/" and "/deposit" are the same request
  // as far as a shared link is concerned.
  const normalised =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;

  const target = LEGACY_ROUTES[normalised];
  if (!target) return null;

  return query ? `${target}?${query}` : target;
};

export type TransferDirection = "to-trading" | "to-funding";

/**
 * A link into the transfer form with the direction already chosen.
 *
 * Exists so the Trade screen's fund button stops being a second implementation
 * of a transfer form. The proposal names this specifically: entry points
 * deep-link rather than duplicating UI.
 */
export const transferLink = (
  direction: TransferDirection,
  asset?: string
): string => {
  const params = new URLSearchParams({ direction });
  if (asset) params.set("asset", asset);
  return `${WALLET.transfer}?${params.toString()}`;
};

export const depositLink = (asset?: string): string =>
  asset ? `${WALLET.deposit}?asset=${encodeURIComponent(asset)}` : WALLET.deposit;
