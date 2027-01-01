import { afterEach, describe, expect, it } from "vitest";
import { resetRuntimeConfig, setRuntimeConfig } from "@orderbook/core/config";

import { NAV_ITEMS, currentNavItem, desktopNav, mobileNav, visible, type NavItem } from "./nav";
import { LEGACY_ROUTES, TRADE } from "./wallet";
import { BUY_COINS } from "@/copy/buyCoins";
import { TERMS } from "@/copy/terms";
import { WALLET } from "./wallet";

describe("navigation", () => {
  it("recognises Trade on any single market and retains the configured destination", () => {
    setRuntimeConfig({ LANDING_PAGE: "UnitVQ" });
    for (const path of ["/trading/UnitVQ", "/trading/PDEXUSDT", "/trading/local:8-local:7/"]) {
      const current = currentNavItem(path);
      expect(current?.label).toBe(TERMS.trade);
      expect(current?.to).toBe(TRADE.trading("UnitVQ"));
    }
    expect(currentNavItem("/trading/a/b")).toBeUndefined();
    expect(currentNavItem("/trading-not-a-route")).toBeUndefined();
    expect(currentNavItem("/wallet/activity")?.label).toBe(TERMS.funds);
    expect(currentNavItem("/markets")?.label).toBe(TERMS.markets);
    expect(currentNavItem("/")?.label).toBe("Home");
  });

  afterEach(() => resetRuntimeConfig());
  it("sends Trade to the configured landing pair, set after this module loaded", () => {
    setRuntimeConfig({ LANDING_PAGE: "UnitVQ" });
    expect(desktopNav().find((item) => item.label === TERMS.trade)?.to).toBe(TRADE.trading("UnitVQ"));
  });

  it("names the destinations as docs/UX.md section 1 does", () => {
    // Review 2026-11-18, 2.2 stuck point 11: the bar said Wallet and Activity.
    expect(desktopNav().slice(0, 4).map((i) => i.label)).toEqual(["Home", TERMS.markets, TERMS.trade, TERMS.funds]);
    expect(desktopNav().find((i) => i.label === TERMS.funds)?.to).toBe(WALLET.root);
  });

  it("keeps History inside Funds, not in the bar", () => {
    // Positive twin: the bar does list Funds, the page History lives in.
    const to = NAV_ITEMS.map((i) => i.to);
    expect(to).toContain(WALLET.root);
    expect(to).not.toContain(WALLET.activity);
    expect(NAV_ITEMS.map((i) => i.label)).not.toContain(TERMS.history);
  });

  it("opens Home from the same first destination at every width", () => {
    for (const links of [desktopNav(), mobileNav()]) {
      expect(links[0]).toMatchObject({ to: "/", label: "Home" });
    }
  });

  it("names the old swap entry for the real buy flow", () => {
    expect(mobileNav().find(item => item.to === "/swap")?.label).toBe(BUY_COINS.title);
  });
  it("gives desktop and mobile the same items in the same order, bar declared exceptions", () => {
    /*
      UX learnings 5.9. MM had two hand-maintained arrays that had already
      drifted - four items against six, in different orders - so which product a
      user saw depended on their window width.
    */
    const desktop = desktopNav().map((i) => i.label);
    const mobileShared = mobileNav()
      .filter((i) => !i.mobileOnly)
      .map((i) => i.label);

    expect(mobileShared).toEqual(desktop);
  });

  it("shows every desktop item on mobile too", () => {
    // Divergence is allowed in one direction only. An item reachable on a
    // laptop and not on a phone is a feature that disappears when you travel.
    const mobile = new Set(mobileNav().map((i) => i.to));
    for (const item of desktopNav()) {
      expect(mobile.has(item.to)).toBe(true);
    }
  });

  it("never points at a path that only redirects", () => {
    // A nav entry aimed at a redirect works, but it costs every user an extra
    // navigation and it hides the fact that the target moved.
    for (const item of NAV_ITEMS) {
      expect(Object.keys(LEGACY_ROUTES)).not.toContain(item.to);
    }
  });

  it("offers no Rewards stub", () => {
    // Review 2026-11-18, story A1: /rewards was an OFE stub with nothing behind
    // it. The positive twin proves the probe reads destinations at all.
    const to = NAV_ITEMS.map((i) => i.to);
    expect(to).toContain(TRADE.markets);
    expect(to).not.toContain("/rewards");
    expect(NAV_ITEMS.map((i) => i.label)).not.toContain("Rewards");
  });

  it("has no duplicate destinations", () => {
    const seen = new Set<string>();
    for (const item of NAV_ITEMS) {
      expect(seen.has(item.to)).toBe(false);
      seen.add(item.to);
    }
  });

  it("keeps the bar short enough to stay a workspace", () => {
    // Learnings 5.5: default to excluding. This is a tripwire, not a law - if
    // it fails, the question is whether the new link earns its place.
    expect(desktopNav().length).toBeLessThanOrEqual(5);
  });
});

describe("availability", () => {
  const item = (to: string, available?: () => boolean): NavItem => ({
    to,
    label: to,
    available,
  });

  it("keeps an item with no opinion about availability", () => {
    /*
      The default is what matters here. Omitting the field must SHOW the link:
      a link wrongly shown is visible and gets reported, a link wrongly hidden
      is invisible and does not. Most items will never set this.
    */
    expect(visible([item("/a")]).map((i) => i.to)).toEqual(["/a"]);
  });

  it("drops an item whose feature this build does not have", () => {
    // The faucet case: there is no faucet on mainnet, so a mainnet build must
    // not offer one. Learnings 5.8 row three - remove it, do not disable it.
    const out = visible([item("/a"), item("/faucet", () => false), item("/b")]);
    expect(out.map((i) => i.to)).toEqual(["/a", "/b"]);
  });

  it("keeps one whose feature IS present, without reordering the rest", () => {
    const out = visible([item("/a"), item("/faucet", () => true), item("/b")]);
    expect(out.map((i) => i.to)).toEqual(["/a", "/faucet", "/b"]);
  });

  it("applies the same filter to both navs", () => {
    /*
      The 5.9 failure wearing a new hat. If availability were filtered in one
      nav and not the other, the faucet would vanish from the drawer and stay
      in the bar, and which product you saw would again depend on width.
    */
    const desktop = new Set(desktopNav().map((i) => i.to));
    const mobile = new Set(mobileNav().map((i) => i.to));
    for (const nav of [desktop, mobile]) {
      for (const it of NAV_ITEMS) {
        if (it.available && !it.available()) expect(nav.has(it.to)).toBe(false);
      }
    }
  });

  it("puts the faucet at EVERY width, not just in the drawer", () => {
    /*
      Learnings 3.6, and this test exists because I shipped the bug first. As a
      mobileOnly item the faucet had no desktop link at any width - and on
      testnet it is the only route from "I have an account" to "I have
      something to trade", so that band covered every laptop.

      Asserted on the item rather than on desktopNav(), so it fails for the
      right reason on a build where the faucet is switched off entirely.
    */
    const faucet = NAV_ITEMS.find((i) => i.to === "/faucet");
    expect(faucet?.mobileOnly).toBeFalsy();
  });

  it("gates the faucet link on the faucet existing", () => {
    // Not a test of which way it resolves - that is a build setting. A test of
    // the fact that SOMETHING gates it, so the link cannot be freed by a later
    // edit without this failing.
    const faucet = NAV_ITEMS.find((i) => i.to === "/faucet");
    expect(faucet).toBeDefined();
    expect(typeof faucet!.available).toBe("function");
  });
});
