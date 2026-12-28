/** A wait worked out from the network's own values, never a promise: always "about", and never short. */
const about = (n: number, unit: string) => `about ${n} ${unit}${n === 1 ? "" : "s"}`;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export const aboutTime = (ms: number): string =>
  ms <= 90 * MINUTE ? about(Math.max(1, Math.ceil(ms / MINUTE)), "minute")
    : ms <= 48 * HOUR ? about(Math.ceil(ms / HOUR), "hour") : about(Math.ceil(ms / (24 * HOUR)), "day");
