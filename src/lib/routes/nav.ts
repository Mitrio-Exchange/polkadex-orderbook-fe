import { WALLET } from "./wallet";
import { defaultConfig } from "@orderbook/core/config";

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
  /**
   * Shown in the mobile drawer only.
   *
   * The drawer is a list with room to spare; the desktop bar is a horizontal
   * strip competing with the market selector and the connect button. That is a
   * real difference in available space, so it is allowed - but it has to be
   * stated here rather than emerging from two files being edited apart.
   */
  mobileOnly?: boolean;
};

export const NAV_ITEMS: NavItem[] = [
  { to: "/markets", label: "Markets" },
  { to: `/trading/${defaultConfig.landingPageMarket}`, label: "Trade" },
  { to: WALLET.root, label: "Wallet" },
  { to: WALLET.activity, label: "Activity" },
  { to: "/rewards", label: "Rewards", mobileOnly: true },
  { to: "/swap", label: "Buy / Swap", mobileOnly: true },
];

export const desktopNav = (): NavItem[] =>
  NAV_ITEMS.filter((i) => !i.mobileOnly);

/** Everything, in one order, so the two navs cannot disagree about sequence. */
export const mobileNav = (): NavItem[] => NAV_ITEMS;
