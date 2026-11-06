import { describe, expect, it } from "vitest";
import { recentPricePlot } from "./recentPrices";

const point = (units: string, at = 1000) => ({ units, price: units, at });
describe("a price trace in trade order, without invented history", () => {
  it("draws no path for an empty window and one centered dot for one trade", () => {
    expect(recentPricePlot([])).toEqual([]);
    expect(recentPricePlot([point("10")])).toEqual([{ x: 150, y: 50 }]);
  });
  it("keeps distinct fills at the same time and does not lose price differences above float precision", () => {
    expect(recentPricePlot([point("9007199254740992"), point("9007199254740993")])).toEqual([
      { x: 4, y: 96 }, { x: 296, y: 4 },
    ]);
  });
  it("keeps flat prices centered instead of drawing a zero baseline", () => {
    expect(recentPricePlot([point("1"), point("1"), point("1")])).toEqual([
      { x: 4, y: 50 }, { x: 150, y: 50 }, { x: 296, y: 50 },
    ]);
  });
});
