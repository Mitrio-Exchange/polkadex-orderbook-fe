import {
  defaultHorzScaleBehavior,
  type InternalHorzScaleItem,
  type LocalizationOptions,
  type TickMark,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";

// A partial hour can look like a different time. Keep native scrolling and
// zoom, but omit ticks too close to either edge of the plot to show HH:MM.
export class ChartTimeAxis extends defaultHorzScaleBehavior() {
  plot?: { timeToCoordinate(time: UTCTimestamp): number | null; width(): number };

  constructor(private readonly fontSize: () => number) {
    super();
  }

  override cacheKey(item: InternalHorzScaleItem) {
    // The library caches by timestamp. Moving an edge tick into view must
    // recover its original label, and vice versa. Whole-second candle times
    // have millisecond keys divisible by 1000, leaving -1 for a blank label.
    const key = super.cacheKey(item);
    if (!this.plot) return key;
    const x = this.plot.timeToCoordinate((key / 1000) as UTCTimestamp);
    const half = 1.45 * this.fontSize();
    return x === null || x < half || x + half > this.plot.width() ? -1 : key;
  }

  override formatTickmark(mark: TickMark, options: LocalizationOptions<Time>) {
    return this.cacheKey(mark.time) === -1 ? "" : super.formatTickmark(mark, options);
  }
}
