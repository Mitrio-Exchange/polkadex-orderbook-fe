import { describe, expect, it } from "vitest";

import { NAV_ITEMS, desktopNav, mobileNav } from "./nav";
import { LEGACY_ROUTES } from "./wallet";

describe("navigation", () => {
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
