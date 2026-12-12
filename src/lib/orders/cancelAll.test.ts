import { describe, it, expect } from "vitest";

import { cancelAllScope, cancelAllConfirm, cancelAllLabel } from "./cancelAll";
import type { CancellableOrder } from "./cancellable";

/*
 * The risk in cancel-all is not the cancelling, it is the SCOPE. The mutation
 * takes one market, so a control labelled "Cancel all" beside a list showing
 * several markets would cancel a subset while reading as everything - and the
 * user only finds out by looking for orders that are still there.
 *
 * These pin the scope, and pin that the copy always names both numbers the user
 * needs: how many, and where.
 */

const o = (market: string, status = "OPEN"): CancellableOrder => ({
  orderId: `${market}-${Math.random()}`,
  market,
  status,
});

describe("cancelAllScope", () => {
  it("offers nothing when there are no orders", () => {
    expect(cancelAllScope([], "PDEX-2")).toEqual({ kind: "nothing" });
    expect(cancelAllScope(null, "PDEX-2")).toEqual({ kind: "nothing" });
    expect(cancelAllScope(undefined, null)).toEqual({ kind: "nothing" });
  });

  it("counts only the orders in the named market", () => {
    // The whole point. Three orders, two markets, one call.
    const s = cancelAllScope([o("PDEX-2"), o("PDEX-2"), o("WETH-1")], "PDEX-2");
    expect(s).toEqual({ kind: "ready", market: "PDEX-2", count: 2 });
  });

  it("offers nothing when the named market has none, even if others do", () => {
    // Not "ready with count 0" - the control should not be there at all.
    expect(cancelAllScope([o("WETH-1")], "PDEX-2")).toEqual({ kind: "nothing" });
  });

  it("infers the market when every order is in the same one", () => {
    const s = cancelAllScope([o("PDEX-2"), o("PDEX-2")], null);
    expect(s).toEqual({ kind: "ready", market: "PDEX-2", count: 2 });
  });

  it("refuses to guess when orders span markets and none was named", () => {
    /*
      Activity lists every market. Picking the first would cancel a subset and
      report success, which is the worst outcome available: the user believes
      they are flat and they are not.
    */
    const s = cancelAllScope([o("PDEX-2"), o("WETH-1")], null);
    expect(s.kind).toBe("ambiguous");
    if (s.kind !== "ambiguous") throw new Error("expected ambiguous");
    expect(s.markets.sort()).toEqual(["PDEX-2", "WETH-1"]);
  });

  it("ignores orders that are not cancellable", () => {
    // Reuses cancelEligibility, so a filled or already-cancelled order cannot
    // inflate the count the confirmation is about to promise.
    const s = cancelAllScope([o("PDEX-2"), o("PDEX-2", "CANCELLED")], "PDEX-2");
    expect(s).toEqual({ kind: "ready", market: "PDEX-2", count: 1 });
  });
});

describe("the copy names both facts", () => {
  const ready = cancelAllScope([o("PDEX-2"), o("PDEX-2")], "PDEX-2");

  it("calls the current count waiting orders and falls back to the market ID for blank labels", () => {
    expect(cancelAllConfirm(ready, "  ")).toContain("2 waiting orders");
    expect(cancelAllConfirm(ready, "  ")).toContain("PDEX-2");
    expect(cancelAllLabel(ready, "  ")).toContain("PDEX-2");
    expect(cancelAllConfirm(ready, "  PDEX/USDT  ")).not.toContain("  ");
  });

  it("states the count and the market", () => {
    const msg = cancelAllConfirm(ready)!;
    expect(msg).toContain("2");
    expect(msg).toContain("PDEX-2");
  });

  it("uses a human market label when one is supplied", () => {
    expect(cancelAllConfirm(ready, "PDEX/USDT")).toContain("PDEX/USDT");
    expect(cancelAllLabel(ready, "PDEX/USDT")).toContain("PDEX/USDT");
  });

  it("does not say 'all 1'", () => {
    // Small thing, but "cancel all 1 of your orders" reads as a machine talking.
    const one = cancelAllScope([o("PDEX-2")], "PDEX-2");
    const msg = cancelAllConfirm(one)!;
    expect(msg).toContain("1 waiting order");
    expect(msg).not.toContain("all 1");
  });

  it("names the market in the BUTTON, not only the confirmation", () => {
    // A user who never opens the confirmation still has to be able to tell what
    // the control does.
    expect(cancelAllLabel(ready)).toContain("PDEX-2");
  });

  it("returns null for every scope that is not actionable", () => {
    const nothing = cancelAllScope([], null);
    const ambiguous = cancelAllScope([o("A"), o("B")], null);
    for (const s of [nothing, ambiguous]) {
      expect(cancelAllConfirm(s)).toBeNull();
      expect(cancelAllLabel(s)).toBeNull();
    }
  });
});
