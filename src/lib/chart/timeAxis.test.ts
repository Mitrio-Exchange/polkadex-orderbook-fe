import { expect, it } from "vitest";
import type { ChartOptions, TickMark, UTCTimestamp } from "lightweight-charts";
import { ChartTimeAxis } from "./timeAxis";

it("does not reuse a clipped label after pan, zoom or a text size change", () => {
  let x = 9;
  let width = 180;
  let font = 12;
  const axis = new ChartTimeAxis(() => font);
  axis.setOptions({
    timeScale: { timeVisible: true, secondsVisible: false },
    localization: { locale: "en-GB", dateFormat: "dd MMM 'yy" },
  } as ChartOptions);
  const start = 1758470400 as UTCTimestamp;
  const time = axis.convertHorzItemToInternal(start);
  const mark = { originalTime: start, time, weight: 30, index: 0 } as TickMark;
  const label = () => axis.formatTickmark(mark, axis.options().localization);
  axis.plot = {
    timeToCoordinate: value => value === start ? x : null,
    width: () => width,
  };
  const hidden = axis.cacheKey(time);
  expect(label()).toBe("");
  x = 25;
  expect(label()).toBe("16:00");
  const visible = axis.cacheKey(time);
  expect(visible).not.toBe(hidden);
  font = 24;
  expect(label()).toBe("");
  expect(axis.cacheKey(time)).toBe(hidden);
  x = 90;
  expect(label()).toBe("16:00");
  expect(axis.cacheKey(time)).toBe(visible);
  width = 106;
  expect(label()).toBe("");
  expect(axis.cacheKey(time)).toBe(hidden);
  width = 180;
  expect(label()).toBe("16:00");
  expect(axis.cacheKey(axis.convertHorzItemToInternal((start + 3600) as UTCTimestamp))).not.toBe(visible);
});
