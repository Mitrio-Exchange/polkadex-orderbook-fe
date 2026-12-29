import { describe, it, expect } from "vitest";

import { chartColors, candleColors, chartThemeOptions } from "./theme";

const reader = (vars: Record<string, string>) => (name: string) => vars[name] ?? "";

describe("chart colours come from the theme variables", () => {
  it("uses --up and --down for candles", () => {
    const c = chartColors(reader({ "--up": "#127a50", "--down": "#c41e38" }));
    expect(candleColors(c)).toMatchObject({ upColor: "#127a50", downColor: "#c41e38" });
  });

  it("follows the red-up swap without knowing it exists", () => {
    /*
      Learnings 3.8. The preference swaps the two variables, per theme. A chart
      with its own literals would show rising prices in the colour this user
      has said means falling.
    */
    const normal = candleColors(chartColors(reader({ "--up": "#2ebd85", "--down": "#f6465d" })));
    const swapped = candleColors(chartColors(reader({ "--up": "#f6465d", "--down": "#2ebd85" })));
    expect(swapped.upColor).toBe(normal.downColor);
    expect(swapped.downColor).toBe(normal.upColor);
  });

  it("trims what getComputedStyle returns", () => {
    // Custom property values come back with their leading space.
    expect(chartColors(reader({ "--up": " #127a50 " })).up).toBe("#127a50");
  });

  it("falls back rather than drawing invisible candles when a variable is missing", () => {
    const c = chartColors(reader({}));
    for (const v of Object.values(c)) expect(v).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it("uses the figure green for fallback candles, including wick and border", () => {
    const colours = candleColors(chartColors(reader({})));
    expect(colours).toMatchObject({ upColor: "#00e676", borderUpColor: "#00e676", wickUpColor: "#00e676" });
  });

  it("uses the approved red for fallback candles when the down colour is missing", () => {
    const colours = candleColors(chartColors(reader({ "--down": "  " })));
    expect(colours).toMatchObject({ downColor: "#ff4d4d", borderDownColor: "#ff4d4d", wickDownColor: "#ff4d4d" });
  });

  it("colours every wick and border, not just the body", () => {
    const k = candleColors(chartColors(reader({ "--up": "#111111", "--down": "#222222" })));
    expect([k.upColor, k.borderUpColor, k.wickUpColor]).toEqual(["#111111", "#111111", "#111111"]);
    expect([k.downColor, k.borderDownColor, k.wickDownColor]).toEqual(["#222222", "#222222", "#222222"]);
  });

  it("puts the grid and axis borders in the border colour", () => {
    const o = chartThemeOptions(chartColors(reader({ "--border": "#abcdef" })));
    expect(o.grid.horzLines.color).toBe("#abcdef");
    expect(o.rightPriceScale.borderColor).toBe("#abcdef");
  });
});
