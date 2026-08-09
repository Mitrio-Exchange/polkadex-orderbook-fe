import { bodyConnectCta } from "./connectCta";

/*
 * Ground truth, from a screenshot: Markets showed THREE prompts to connect a
 * wallet at once - the header button, the walk-through's step 1, and a
 * standalone banner. A screen that asks three times for the same thing is a
 * screen that trusts none of its own components.
 */

describe("bodyConnectCta", () => {
  it("shows NOTHING to a connected user", () => {
    // Checked before the tour, so a connected user mid-tour is never asked to
    // connect again.
    expect(bodyConnectCta({ isConnected: true, tourVisible: true })).toBe("none");
    expect(bodyConnectCta({ isConnected: true, tourVisible: false })).toBe("none");
  });

  it("lets the TOUR own the ask when it is visible", () => {
    // The tour's step 1 has a connect button and explains why. A banner under
    // it repeats the ask without adding the reason.
    expect(bodyConnectCta({ isConnected: false, tourVisible: true })).toBe("tour");
  });

  it("falls back to the banner once the tour is gone", () => {
    // The way in must not disappear just because someone closed an
    // explanation. This is the case the banner exists for.
    expect(bodyConnectCta({ isConnected: false, tourVisible: false })).toBe("prompt");
  });

  it("NEVER returns both - there is no state with two body CTAs", () => {
    for (const isConnected of [true, false]) {
      for (const tourVisible of [true, false]) {
        const result = bodyConnectCta({ isConnected, tourVisible });
        expect(["tour", "prompt", "none"]).toContain(result);
      }
    }
  });
});
