import {
  defaultHorzScaleBehavior,
  TickMarkType,
  type TickMarkFormatter,
  type InternalHorzScaleItem,
  type LocalizationOptions,
  type TickMark,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";

// A local clock can skip an hour at the daylight saving transition.
// Format the timestamp directly so the axis agrees with Candle closes.
export const utcTick: TickMarkFormatter = (time, type) =>
  type === TickMarkType.Time && typeof time === "number"
    ? new Date(time * 1000).toISOString().slice(11, 16)
    : null;

// A partial hour can look like a different time. Keep native scrolling and
// zoom, but omit ticks too close to either edge of the plot to show HH:MM.
export class ChartTimeAxis extends defaultHorzScaleBehavior() {
  plot?: { timeToCoordinate(time: UTCTimestamp): number | null; width(): number };

  constructor(private readonly fontSize: () => number) {
    super();
  }

  override cacheKey(item: InternalHorzScaleItem) {
    // Candle times are whole seconds. Use the spare millisecond to cache
    // the narrow variant separately, so panning restores the full label.
    const key = super.cacheKey(item);
    if (!this.plot) return key;
    const x = this.plot.timeToCoordinate((key / 1000) as UTCTimestamp);
    if (x === null) return -1;
    const room = Math.min(x, this.plot.width() - x) / this.fontSize();
    // Each label is centred. Reserve 1.3em for a day and 2.9em for HH:MM.
    if (room < 0.65) return -1;
    return room < 1.45 ? key + 1 : key;
  }

  override formatTickmark(mark: TickMark, options: LocalizationOptions<Time>) {
    const key = this.cacheKey(mark.time);
    if (key === -1) return "";
    const label = super.formatTickmark(mark, options);
    return key !== super.cacheKey(mark.time) && label.length > 2 ? "" : label;
  }
}
