import { describe, expect, it } from "vitest";

import {
  dayFiguresShown,
  dayFiguresState,
  UNKNOWN_FIGURE,
  hasTickerData,
  isAbsent,
  tickerChange,
  tickerNumber,
  tradeToneClass,
} from "./tickerDisplay";

describe("tickerNumber", () => {
  // THE BUG, EXACTLY. This is the assertion that would have caught the
  // screenshot: `num(undefined)` returned "0" and the screen claimed a price.
  it("does not render a missing price as zero", () => {
    expect(tickerNumber(undefined)).toBe(UNKNOWN_FIGURE);
    expect(tickerNumber(null)).toBe(UNKNOWN_FIGURE);
    expect(tickerNumber(undefined)).not.toBe("0");
  });

  it("treats an empty string as missing, because the API sends numbers as strings", () => {
    expect(tickerNumber("")).toBe(UNKNOWN_FIGURE);
    expect(tickerNumber("   ")).toBe(UNKNOWN_FIGURE);
    expect(tickerNumber("not-a-number")).toBe(UNKNOWN_FIGURE);
  });

  it("still reports a real zero as zero", () => {
    // A market with no trades in 24h has zero volume. That is a measurement,
    // not a gap, and hiding it behind a hyphen would be the opposite error.
    expect(tickerNumber(0)).toBe("0");
    expect(tickerNumber("0")).toBe("0");
  });

  it("formats numbers and honours the decimal cap", () => {
    expect(tickerNumber(1234.5678, 2)).toBe("1,234.57");
    expect(tickerNumber("42.5")).toBe("42.5");
    expect(tickerNumber(1000000, 0)).toBe("1,000,000");
  });

  it("rejects infinities rather than printing them", () => {
    expect(tickerNumber(Infinity)).toBe(UNKNOWN_FIGURE);
    expect(tickerNumber(-Infinity)).toBe(UNKNOWN_FIGURE);
  });
});

describe("tickerChange", () => {
  it("does not paint an unknown change red", () => {
    // The old call site was `market?.price_change_percent_num >= 0 ? "up" : "down"`.
    // `undefined >= 0` is false, so no data was shown as a loss.
    const { text, tone } = tickerChange(undefined);
    expect(tone).toBe("unknown");
    expect(tone).not.toBe("down");
    expect(text).toBe(UNKNOWN_FIGURE);
  });

  it("signs and colours a rise", () => {
    expect(tickerChange(2.5)).toEqual({ text: "+2.50%", tone: "up" });
  });

  it("signs and colours a fall", () => {
    expect(tickerChange(-2.5)).toEqual({ text: "-2.50%", tone: "down" });
  });

  it("calls an exactly flat move flat, not a rise", () => {
    // Green on 0.00% implies an upward move that did not occur.
    const { text, tone } = tickerChange(0);
    expect(text).toBe("0.00%");
    expect(tone).toBe("flat");
    expect(tone).not.toBe("up");
  });

  it("parses string percentages from the API", () => {
    expect(tickerChange("-1.234")).toEqual({ text: "-1.23%", tone: "down" });
  });
});

describe("hasTickerData", () => {
  it("is false for a market that is entirely absent", () => {
    expect(hasTickerData(undefined)).toBe(false);
    expect(hasTickerData(null)).toBe(false);
  });

  it("is false when every ticker field is missing", () => {
    // The screenshot's state: the market object exists (its name rendered) but
    // carries no ticker figures at all.
    expect(
      hasTickerData({ last: undefined, volume: "", price_change_percent_num: null })
    ).toBe(false);
  });

  it("is true when even one figure is present, including a real zero", () => {
    expect(hasTickerData({ last: 0 })).toBe(true);
    expect(hasTickerData({ volume: "12.5" })).toBe(true);
  });
});

describe("isAbsent", () => {
  it("separates missing from zero, which is the whole point", () => {
    expect(isAbsent(undefined)).toBe(true);
    expect(isAbsent(0)).toBe(false);
    expect(isAbsent("0")).toBe(false);
  });
});

describe("tradeToneClass", () => {
  it("paints a trade with no price change neutral, not green", () => {
    expect(tradeToneClass(undefined)).toBe("text-text");
    expect(tradeToneClass(null)).toBe("text-text");
    expect(tradeToneClass("")).toBe("text-text");
  });
  it("still paints a measured rise and fall", () => {
    expect(tradeToneClass(0.5)).toBe("text-up");
    expect(tradeToneClass("-0.1")).toBe("text-down");
  });
  it("paints an unchanged price neutral, like the ticker", () => {
    expect(tradeToneClass(0)).toBe("text-text");
  });
});

describe("dayFiguresShown (issue #52)", () => {
  // The venue's ticker carries no 24-hour figures today, so every market's change
  // and volume are unknown: one sentence says so instead of a hyphen per figure.
  it("is false when no market has a 24-hour change or volume", () => {
    expect(dayFiguresShown([
      { volume: null, price_change_percent_num: Number.NaN },
      { volume: "", price_change_percent_num: undefined },
    ])).toBe(false);
  });

  it("is false for no markets, or a list not read yet", () => {
    expect(dayFiguresShown([])).toBe(false);
    expect(dayFiguresShown(undefined)).toBe(false);
    expect(dayFiguresShown(null)).toBe(false);
  });

  it("is true when one market has a volume, even a zero one, because zero is a measurement", () => {
    expect(dayFiguresShown([{ volume: null, price_change_percent_num: Number.NaN }, { volume: "0" }])).toBe(true);
  });

  it("is true when one market has a change, even a flat one", () => {
    expect(dayFiguresShown([{ volume: null, price_change_percent_num: 0 }])).toBe(true);
  });

  it("ignores a last price, which is not a 24-hour figure", () => {
    expect(dayFiguresShown([{ last: "0.8", volume: null, price_change_percent_num: Number.NaN }])).toBe(false);
  });
});

describe("dayFiguresState (issue #52): a read that found nothing is not 'none'", () => {
  const none = [{ volume: null, price_change_percent_num: Number.NaN }];
  const some = [{ volume: "12", price_change_percent_num: Number.NaN }];

  it("is 'shown' when a market has a figure", () => {
    expect(dayFiguresState({ markets: some, tickersRead: 1 })).toBe("shown");
  });

  it("is 'none' only when tickers were read and none carries a figure", () => {
    expect(dayFiguresState({ markets: none, tickersRead: 1 })).toBe("none");
  });

  it("is 'unknown' while no ticker has been read: still loading, or every read failed", () => {
    expect(dayFiguresState({ markets: none, tickersRead: 0 })).toBe("unknown");
    expect(dayFiguresState({ markets: [], tickersRead: 0 })).toBe("unknown");
  });
});

it("keeps venue precision unless the caller requests rounding", () => {
  expect(tickerNumber("9007199254740993.000001")).toBe("9,007,199,254,740,993.000001");
  expect(tickerNumber(1e-8)).toBe("0.00000001");
  expect(tickerNumber("12.3456", 2)).toBe("12.35");
  expect(tickerNumber("0.0000")).toBe("0");
});
it.each(["1.2oops", "-1", "0x20"])("does not present a bad last price as a trade: %s", value => {
  expect(tickerNumber(value)).toBe(UNKNOWN_FIGURE);
});

it("rounds capped volume without losing integer precision", () => {
  expect(tickerNumber("9007199254740993.49", 0)).toBe("9,007,199,254,740,993");
  expect(tickerNumber("1.005", 2)).toBe("1.01");
  expect(tickerNumber("1e9999999")).toBe(UNKNOWN_FIGURE);
  expect(tickerNumber(-1)).toBe(UNKNOWN_FIGURE);
});

it("counts only displayable prices and volumes and valid signed changes as data", () => {
  expect(hasTickerData({ last: "1bad" })).toBe(false);
  expect(hasTickerData({ volume: -1 })).toBe(false);
  expect(dayFiguresShown([{ volume: "-1" }, { price_change_percent_num: "3bad" }])).toBe(false);
  expect(tickerChange("-1.5bad")).toEqual({ text: UNKNOWN_FIGURE, tone: "unknown" });
  expect(tickerChange("+1.25")).toEqual({ text: "+1.25%", tone: "up" });
  expect(dayFiguresShown([{ price_change_percent_num: "-1" }])).toBe(true);
});
