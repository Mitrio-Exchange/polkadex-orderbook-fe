import { describe, expect, it } from "vitest";
import { orderReadinessState, orderReadinessFresh, ORDER_READINESS_MAX_AGE_MS } from "./orderReadiness";

describe("readiness for new trades", () => {
  it.each([[true, false, "open"], [false, false, "paused"], [true, true, "stopped"], [false, true, "stopped"]] as const)(
    "uses order entry %s and fatal %s as %s", (order_entry_open, fatal, expected) => {
      expect(orderReadinessState({ role: "sequencer", last_ingress_nonce: 40, chain_lag: 50, order_entry_open, fatal })).toBe(expected);
    });
  it("never treats an old, future or missing check as current", () => {
    const value = { state: "open" as const, checkedAt: 1000 };
    expect(orderReadinessFresh(value, 1000)).toBe(true);
    expect(orderReadinessFresh(value, 1000 + ORDER_READINESS_MAX_AGE_MS - 1)).toBe(true);
    expect(orderReadinessFresh(value, 1000 + ORDER_READINESS_MAX_AGE_MS)).toBe(false);
    expect(orderReadinessFresh(value, 999)).toBe(false);
    expect(orderReadinessFresh(undefined, 1000)).toBe(false);
  });
});
