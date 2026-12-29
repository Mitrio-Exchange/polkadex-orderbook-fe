import ts from "typescript";
import { describe, expect, it } from "vitest";

import tailwind from "../../tailwind.config";

/*
  PRICES HAVE THEIR OWN COLORS (#388). Settings can make red mean up. It swaps --up and --down, and
  failure text, success marks and the Remove button used to read the same two, so a failure turned
  green. They read --failure and --success now, which nothing swaps.
*/
// Read from disk: the test runner turns a stylesheet import into nothing.
const css = ts.sys.readFile("src/index.css") ?? "";

const block = (selector: string): Record<string, string> => {
  const at = css.indexOf(`\n${selector} {`);
  if (at < 0) throw new Error(`no ${selector} block in index.css`);
  const body = css.slice(at, css.indexOf("\n}", at));
  return Object.fromEntries([...body.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)].map(([, name, value]) => [name, value]));
};

describe("the setting swaps price colors only", () => {
  it.each([[":root", '[data-updown="redup"]'], ['[data-theme="light"]', '[data-theme="light"][data-updown="redup"]']])(
    "%s", (theme, swapped) => {
      const usual = block(theme);
      expect(usual["--success"]).toMatch(/^#[0-9a-f]{6}$/);
      expect(usual["--failure"]).toMatch(/^#[0-9a-f]{6}$/);
      const dark = theme === ":root";
      expect(usual["--up"]).toBe(dark ? "#00e676" : "#087f4c");
      expect(usual["--success"]).toBe(dark ? "#0ca564" : "#087f4c");
      expect([usual["--success"], usual["--failure"]]).toEqual([usual["--up-fill"], usual["--down-fill"]]);
      expect(usual["--failure"]).toBe(usual["--down"]);
      expect(block(swapped)).toEqual({
        "--up": usual["--down"], "--down": usual["--up"],
        "--up-fill": usual["--down-fill"], "--down-fill": usual["--up-fill"],
      });
    });

  it.each([
    [":root", '[data-updown="redup"]', "#ff4d4d"],
    ['[data-theme="light"]', '[data-theme="light"][data-updown="redup"]', "#a41313"],
  ])("keeps the approved red for failures and the red price side in %s", (theme, reversed, red) => {
    expect(block(theme)["--failure"]).toBe(red);
    expect(block(theme)["--down"]).toBe(red);
    expect(block(reversed)["--up"]).toBe(red);
  });

  it("gives each its own class color", () => {
    expect(tailwind.theme.extend.colors).toMatchObject({
      up: "var(--up)", down: "var(--down)", success: "var(--success)", failure: "var(--failure)",
    });
  });
});

const SOURCES = import.meta.glob<string>(["../**/*.{ts,tsx}", "!../**/*.test.{ts,tsx}"], { query: "?raw", import: "default", eager: true });

/**
 * Every place that may read a price color, with how many times. A new price, side or change belongs
 * here. An error, a warning, a done mark or a removal does not: use `failure` or `success`.
 */
const PRICES: Record<string, number> = {
  "../components/trading/OrderbookSide.tsx": 2, // asks and bids
  "../features/simpleTrade/SimpleTrade.tsx": 4, // the day's change; the buy and sell switch
  "./chart/theme.ts": 4, // candles, and their fallback
  "./trading/tickerDisplay.ts": 2, // the last trade's direction
  "../pages/History.tsx": 6, // sides of orders and trades
  "../pages/Markets.tsx": 2, // the day's change
  "../pages/Trade.tsx": 4, // the day's change; sides of waiting trades
  "../ui/index.tsx": 2, // the buy and sell buttons
};

/** A Tailwind color class, or the variable itself. */
const READS = /\b(?:text|bg|border|ring|outline|divide|decoration|accent|caret|shadow|fill|stroke|from|via|to)(?:-[trblxy])?-(?:up|down)(?![\w-])|["'(]--(?:up|down)(?:-fill)?["')]/g;

describe("who reads a price color", () => {
  it("is a price, a side or a change, never a failure or a success", () => {
    const uses = Object.entries(SOURCES).flatMap(([path, source]): [string, number][] => {
      const found = source.match(READS) ?? [];
      return found.length ? [[path, found.length]] : [];
    });
    expect(Object.fromEntries(uses)).toEqual(PRICES);
  });

  it("is never an alert, and never a button that does not follow a side", () => {
    // The counts above would miss a price and an alert that trade colors within one file.
    const wrong = Object.entries(SOURCES).flatMap(([path, source]) =>
      (source.match(/<[^<>]*role="alert"[^<>]*-(?:up|down)\b|variant="(?:buy|sell)"/g) ?? []).map((found) => `${path}: ${found}`));
    expect(wrong).toEqual([]);
  });

  it("is never a rule in the stylesheet, which only defines them", () => {
    expect(css.match(/var\(--(?:up|down)(?:-fill)?\)|@apply[^;]*-(?:up|down)\b/g)).toBeNull();
  });
});
