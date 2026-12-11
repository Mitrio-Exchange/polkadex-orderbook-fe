import { marketReadiness, marketUnavailableMessage } from "./marketState";

/*
 * Ground truth: clicking "Pro" produced a BLACK PAGE. The Pro order form reads
 * market.baseAsset.id unguarded while the Simple view guards every access, so
 * mounting Pro before the market list resolved threw and unmounted the app.
 */

describe("marketReadiness", () => {
  const full = { id: "PDEX-2", baseAsset: { id: "PDEX" }, quoteAsset: { id: "2" } };

  it("is ready only when BOTH assets are resolvable", () => {
    // These are the exact fields the order form dereferences. Anything less is
    // a market that cannot answer the question the terminal asks of it.
    expect(marketReadiness(full, "PDEX-2", false)).toEqual({ state: "ready" });
  });

  it("is loading while the list has not arrived", () => {
    expect(marketReadiness(undefined, "PDEX-2", true)).toEqual({ state: "loading" });
    expect(marketReadiness(null, "PDEX-2", true)).toEqual({ state: "loading" });
  });

  it("is UNKNOWN, not loading, once the list has arrived without it", () => {
    // Collapsing these two is the trap: a spinner that never ends, for a market
    // that will never exist.
    expect(marketReadiness(undefined, "NOPE-1", false)).toEqual({
      state: "unknown",
      id: "NOPE-1",
    });
  });

  it("treats a partially populated market as NOT ready", () => {
    // A truthy `market` with no assets is the precise shape that made
    // `market.baseAsset.id` throw.
    expect(marketReadiness({ id: "PDEX-2" }, "PDEX-2", false).state).toBe("unknown");
    expect(
      marketReadiness({ id: "PDEX-2", baseAsset: { id: "PDEX" } }, "PDEX-2", false).state
    ).toBe("unknown");
    expect(
      marketReadiness({ id: "PDEX-2", baseAsset: null, quoteAsset: { id: "2" } }, "PDEX-2", false)
        .state
    ).toBe("unknown");
  });

  it("is ready even while loading, if the market is already resolvable", () => {
    // A background refetch must not blank a terminal the user is already using.
    expect(marketReadiness(full, "PDEX-2", true)).toEqual({ state: "ready" });
  });
});

describe("marketUnavailableMessage", () => {
  it("names the market and offers the two real explanations", () => {
    const msg = marketUnavailableMessage("NOPE-1");
    expect(msg).toContain("NOPE-1");
    expect(msg).toMatch(/check the link or browse markets/i);
    // "Something went wrong" would leave the user with no next action. Delisted
    // or a bad link are the two things they can actually check.
    expect(msg.toLowerCase()).toContain("delisted");
    expect(msg.toLowerCase()).toContain("link");
  });
});
