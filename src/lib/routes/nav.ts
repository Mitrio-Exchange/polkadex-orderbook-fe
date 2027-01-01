import { matchPath } from "react-router-dom";
import { TRADE, WALLET } from "./wallet";
import { defaultConfig } from "@orderbook/core/config";

import { faucetEnabled } from "@/lib/faucet/api";
import { BUY_COINS } from "@/copy/buyCoins";
import { TERMS } from "@/copy/terms";
import { SHELL } from "@/copy/shell";

/**
 * The navigation, once, for every viewport.
 *
 * WHY ONE ARRAY (UX learnings 5.9)
 * MM had two: `NAV` in `Header.tsx` and `MOBILE_NAV` in `AppShell.tsx`. They had
 * already drifted - desktop carried four items, mobile carried six, in a
 * different order - so which product you saw depended on your window width. A
 * reviewer comparing a phone against a laptop reports that as a bug, correctly.
 *
 * I made it worse before I read the rule: restructuring the routes, I edited
 * both arrays by hand and left them disagreeing in new ways. That is the exact
 * mechanism the rule describes, and hand-editing two lists is not a discipline
 * that survives a busy afternoon.
 *
 * WHERE THEY MAY DIFFER, AND HOW
 * Only by `mobileOnly`, and only as a declared decision. Divergence you can read
 * in one place is a design; divergence spread across two files is drift.
 *
 * WHAT IS DELIBERATELY NOT HERE (learnings 5.5)
 * The product owner's rule: "I am against adding unnecessary links to the
 * orderbook, as they can distract traders from what they are there to do."
 * Default to excluding. The trading screen is a workspace.
 */

export type NavItem = {
  to: string;
  label: string;
  pattern?: string;
  /**
   * Shown in the mobile drawer only.
   *
   * The drawer is a list with room to spare; the desktop bar is a horizontal
   * strip competing with the market selector and the connect button. That is a
   * real difference in available space, so it is allowed - but it has to be
   * stated here rather than emerging from two files being edited apart.
   */
  mobileOnly?: boolean;
  /**
   * Whether this deployment has the thing the link points at.
   *
   * Only for a route that CANNOT EVER work on this build, which is the third
   * row of the learnings 5.8 table: remove it, do not disable it. The faucet is
   * the case - there is no faucet on mainnet, so a mainnet build must not offer
   * one. Anything merely unfinished or blocked on a prior step belongs in the
   * nav with the page explaining itself, not behind this.
   */
  available?: () => boolean;
};

// The desktop bar, mobile tabs and drawer share these four main destinations.
export const PRIMARY_NAV: NavItem[] = [
  { to: "/", label: TERMS.home },
  { to: TRADE.markets, label: TERMS.markets },
  // A getter: this array is built when the module loads, before main.tsx has set the runtime
  // config, so a value read here was always the default pair, not the configured LANDING_PAGE.
  { get to() { return TRADE.trading(defaultConfig.landingPageMarket); }, label: TERMS.trade, pattern: TRADE.trading(":id") },
  { to: WALLET.root, label: TERMS.funds },
];

export const NAV_ITEMS: NavItem[] = [
  ...PRIMARY_NAV,
  { to: "/swap", label: BUY_COINS.title, mobileOnly: true },
  /*
    DELIBERATELY NOT mobileOnly, and I had it wrong first.

    Learnings 3.6: hiding something at a breakpoint assumes the smaller screen
    has another route to the same thing. Here it was the larger screen that
    lost it - as a drawer-only item, a desktop user had NO link to the faucet
    at any width, and on testnet the faucet is the only way to get funds at
    all. That is the "band where it is unreachable" failure with the band
    covering every laptop.

    It does not fight learnings 5.5 either. This entry exists only while
    ENABLE_FAUCET is on, so it is absent from mainnet entirely rather than
    being one more permanent link competing with the trading screen.
  */
  { to: "/faucet", label: SHELL.testTokens, available: faucetEnabled },
];

/**
 * Drop items this deployment does not have.
 *
 * Exported so it can be tested against synthetic items: the real predicates
 * read build-time env, which is fixed by the time a test runs, so testing
 * through `NAV_ITEMS` would only ever exercise one branch.
 *
 * An item with no `available` is always present. That default matters - it
 * means forgetting the field shows the link rather than hiding it, and a link
 * that should have been hidden is visible and reportable, where one wrongly
 * hidden is invisible and is not.
 */
export const visible = (items: NavItem[]): NavItem[] =>
  items.filter((i) => !i.available || i.available());

// Trade links to the configured landing market, but any pair belongs to
// the same destination. Keep the drawer, desktop and phone bar in sync.
export function currentNavItem(pathname: string) {
  return visible(NAV_ITEMS).find(item => matchPath({
    path: item.pattern ?? item.to, end: item.to !== WALLET.root,
  }, pathname));
}

export const desktopNav = (): NavItem[] =>
  visible(NAV_ITEMS).filter((i) => !i.mobileOnly);

/** Everything, in one order, so the two navs cannot disagree about sequence. */
export const mobileNav = (): NavItem[] => visible(NAV_ITEMS);
