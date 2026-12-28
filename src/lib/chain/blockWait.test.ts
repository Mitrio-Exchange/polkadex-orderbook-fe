import { describe, expect, it } from "vitest";
import { blockWaitMs } from "./blockWait";
import { aboutTime } from "@/copy/wait";

describe("a wait in blocks, said as a time", () => {
  it.each([
    [1300n, 1100n, 12_000, 2_400_000],
    [1101n, 1100n, 6_000, 6_000],
    [1100n, 1100n, 6_000, 0],
    [1000n, 1100n, 6_000, 0],
  ])("from block %s, now %s, at %s ms", (opensAt, now, blockTime, ms) => {
    expect(blockWaitMs(opensAt, now, blockTime)).toBe(ms);
  });
  it.each([[null, 1n, 6_000], [2n, 1n, null], [2n, 1n, 0], [2n, 1n, NaN], [2n ** 64n, 1n, 6_000]] as const)(
    "gives no time when part of it is unknown or absurd (%s, %s, %s)", (opensAt, now, blockTime) => {
      expect(blockWaitMs(opensAt, now, blockTime)).toBeNull();
    });
  it.each([
    [1, "about 1 minute"], [60_000, "about 1 minute"], [61_000, "about 2 minutes"], [2_400_000, "about 40 minutes"],
    [5_400_000, "about 90 minutes"], [5_400_001, "about 2 hours"], [86_400_000, "about 24 hours"], [172_800_000, "about 48 hours"], [172_800_001, "about 3 days"],
  ])("never says less than the wait (%s ms: %s)", (ms, text) => { expect(aboutTime(ms)).toBe(text); });
});
