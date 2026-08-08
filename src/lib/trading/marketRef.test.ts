import { isUnrenderable, marketId, marketLabel } from "./marketRef";

/*
 * Ground truth, and the exact object from the crash report:
 *
 *   "Objects are not valid as a React child (found: object with keys {id, name,
 *    baseAsset, quoteAsset, minPrice, minQty, basePrecision, quotePrecision,
 *    maxVolume, minVolume, price_tick_size, qty_step_size})"
 *
 * An order's `market` field is the market OBJECT. Rendering it blanked the app,
 * and passing it to the cancel logic disabled cancel permanently while every
 * test passed - because every test fed that function a string.
 */

// The real shape, not a convenient one.
const MARKET_OBJECT = {
  id: "PDEX-2",
  name: "PDEX/USDT",
  baseAsset: { id: "PDEX", ticker: "PDEX" },
  quoteAsset: { id: "2", ticker: "USDT" },
  minPrice: "0.01",
  minQty: "0.001",
  basePrecision: 8,
  quotePrecision: 8,
  maxVolume: "1000000",
  minVolume: "0.1",
  price_tick_size: "0.01",
  qty_step_size: "0.001",
};

describe("marketId", () => {
  it("reads the id off the market OBJECT - the case that broke cancel", () => {
    expect(marketId(MARKET_OBJECT)).toBe("PDEX-2");
  });

  it("passes a string through", () => {
    expect(marketId("PDEX-2")).toBe("PDEX-2");
    expect(marketId("  PDEX-2  ")).toBe("PDEX-2");
  });

  it("returns null rather than guessing", () => {
    // A cancel sent to a market we could not identify is worse than one that
    // refuses to fire.
    expect(marketId(null)).toBeNull();
    expect(marketId(undefined)).toBeNull();
    expect(marketId("")).toBeNull();
    expect(marketId("   ")).toBeNull();
    expect(marketId({})).toBeNull();
    expect(marketId({ id: null })).toBeNull();
    expect(marketId({ name: "PDEX/USDT" })).toBeNull();
  });
});

describe("marketLabel", () => {
  it("prefers the human name over the internal id", () => {
    expect(marketLabel(MARKET_OBJECT)).toBe("PDEX/USDT");
  });

  it("falls back to the id when there is no name", () => {
    expect(marketLabel({ id: "PDEX-2" })).toBe("PDEX-2");
  });

  it("NEVER returns an object, for any input", () => {
    // This is the property that keeps the app on screen.
    for (const input of [MARKET_OBJECT, "PDEX-2", null, undefined, {}, { id: "" }]) {
      expect(typeof marketLabel(input as never)).toBe("string");
    }
  });

  it("is never blank", () => {
    expect(marketLabel(null)).toBe("-");
    expect(marketLabel({}, "fallback")).toBe("fallback");
    expect(marketLabel("", "fallback")).toBe("fallback");
  });
});

describe("isUnrenderable", () => {
  it("identifies exactly what React refuses as a child", () => {
    expect(isUnrenderable(MARKET_OBJECT)).toBe(true);
    expect(isUnrenderable({})).toBe(true);
    expect(isUnrenderable([])).toBe(true);
    expect(isUnrenderable("PDEX-2")).toBe(false);
    expect(isUnrenderable(42)).toBe(false);
    expect(isUnrenderable(null)).toBe(false);
    expect(isUnrenderable(undefined)).toBe(false);
  });
});

describe("the two together - what the row renderers must do", () => {
  it("turns one order object into a safe label and a usable cancel id", () => {
    const order = { orderId: "0xabc", market: MARKET_OBJECT, status: "OPEN" };
    expect(isUnrenderable(marketLabel(order.market))).toBe(false);
    expect(marketId(order.market)).toBe("PDEX-2");
  });
});
