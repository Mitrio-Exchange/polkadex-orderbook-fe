export const CHART_COPY = {
  interval: "Candle interval",
  unconfigured: "We cannot show price history here.",
  unsupported: "We cannot show price history for this market.",
  loading: "Loading price history...",
  empty: "No prices were reported for this period. Try a longer interval.",
  emptyDaily: "No prices were reported for this period. Try another market.",
  failed: "We could not load price history. Check your connection and try again.",
  busy: "The price feed is busy. We will try again automatically.",
  paused: "Live updates paused. The price feed is busy. We will try again automatically.",
  retry: "Try again",
  stale: "Live updates paused. Retrying.",
} as const;
