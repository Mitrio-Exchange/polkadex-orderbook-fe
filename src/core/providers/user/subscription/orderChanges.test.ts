import { describe, expect, it } from "vitest";

import { changedOrders } from "./orderChanges";

const order = (orderId: string, status: string, filledQuantity = "0") => ({ orderId, status, filledQuantity });

describe("changedOrders", () => {
  it("announces nothing on the first look, so opening the app replays no old fill", () => {
    const first = changedOrders(null, [order("13", "CLOSED", "2"), order("15", "OPEN")]);
    expect(first.changed).toEqual([]);
    expect(first.baseline.size).toBe(2);
  });

  it("names a new order, a fill and a cancel, and nothing that stood still", () => {
    const { baseline } = changedOrders(null, [order("13", "OPEN"), order("15", "OPEN", "1")]);
    const next = changedOrders(baseline, [
      order("13", "OPEN", "2"),
      order("15", "OPEN", "1"),
      order("17", "CLOSED", "3"),
    ]);
    expect(next.changed.map((o) => o.orderId)).toEqual(["13", "17"]);
    const after = changedOrders(next.baseline, [order("13", "CANCELLED", "2"), order("17", "CLOSED", "3")]);
    expect(after.changed).toEqual([order("13", "CANCELLED", "2")]);
  });

  it("says nothing of an order that only left the window of newest orders", () => {
    const { baseline } = changedOrders(null, [order("13", "CLOSED", "2"), order("15", "OPEN")]);
    expect(changedOrders(baseline, [order("15", "OPEN")]).changed).toEqual([]);
  });
});
