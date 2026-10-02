import { describe, it, expect } from "vitest";

import { NOTIFICATIONS } from "./notifications";

/*
 * The case that was reported against OFE, and that MFE had too: a Sell of 3
 * PDEX that filled 2.5, the remaining 0.5 cancelled by the engine for being
 * under the minimum. The notice said "Filled ... for 3 PDEX".
 */
const order = (over: Record<string, unknown> = {}) =>
  ({
    side: "Ask",
    type: "LIMIT",
    quantity: "3",
    filledQuantity: "2.5",
    market: { baseAsset: { ticker: "PDEX" }, quoteAsset: { ticker: "USDT" } },
    ...over,
  }) as never;

describe("fill notices report what traded", () => {
  it("a closed order with a cancelled remainder says so", () => {
    const n = NOTIFICATIONS.filledOrder(order());
    expect(n.description).toContain("2.5 of 3 PDEX");
    expect(n.description).toMatch(/remaining 0\.5 PDEX was cancelled/);
    expect(n.message).toMatch(/Partially Filled/);
    expect(n.description).not.toMatch(/for 3 PDEX/);
  });

  it("a partial fill still resting says the rest is open", () => {
    const n = NOTIFICATIONS.partialFilledOrder(order());
    expect(n.description).toContain("2.5 of 3 PDEX");
    expect(n.description).toMatch(/still open/);
  });

  it("a complete fill reads as one", () => {
    const n = NOTIFICATIONS.filledOrder(order({ filledQuantity: "3" }));
    expect(n.description).toContain("Filled 3 PDEX");
    expect(n.message).toMatch(/Order Filled/);
  });
});
