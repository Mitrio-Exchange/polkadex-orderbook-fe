/**
 * Chart colours, read from the same CSS variables as everything else.
 *
 * NOT HARDCODED GREEN AND RED, for two measured reasons:
 *
 * - Learnings 3.7: the light theme's up/down colours are DIFFERENT values from
 *   the dark theme's, because the dark ones fail contrast on white (2.40 and
 *   3.53). A chart with its own literals would reintroduce that failure in the
 *   biggest element on the screen.
 * - Learnings 3.8: the red-up preference swaps `--up` and `--down`, once per
 *   theme. A chart reading the variables inherits all four combinations for
 *   free; a chart with literals shows rising prices in the colour the user has
 *   told us means falling.
 *
 * Import-free. The caller supplies the reader, so this is testable without a
 * DOM and the component can re-run it when the theme attribute changes.
 */

export type CssVarReader = (name: string) => string;

/** Used only if a variable is missing - jsdom, or a stylesheet that failed. */
const FALLBACK: Record<string, string> = {
  "--up": "#2ebd85",
  "--down": "#f6465d",
  "--text": "#e6edf3",
  "--muted": "#8b98a5",
  "--border": "#243040",
  "--surface": "#111821",
};

export type ChartColors = {
  up: string;
  down: string;
  text: string;
  grid: string;
  background: string;
};

export const chartColors = (read: CssVarReader): ChartColors => {
  const v = (name: string) => (read(name) || "").trim() || FALLBACK[name];
  return {
    up: v("--up"),
    down: v("--down"),
    text: v("--muted"),
    grid: v("--border"),
    background: v("--surface"),
  };
};

/** The lightweight-charts options that depend on colour. */
export const chartThemeOptions = (c: ChartColors) => ({
  layout: { background: { color: c.background }, textColor: c.text },
  grid: { vertLines: { color: c.grid }, horzLines: { color: c.grid } },
  rightPriceScale: { borderColor: c.grid },
  timeScale: { borderColor: c.grid },
});

export const candleColors = (c: ChartColors) => ({
  upColor: c.up,
  downColor: c.down,
  borderUpColor: c.up,
  borderDownColor: c.down,
  wickUpColor: c.up,
  wickDownColor: c.down,
});
