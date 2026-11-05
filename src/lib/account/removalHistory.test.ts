// @vitest-environment node
import { describe, expect, it } from "vitest";
import { moreRemovalHistory, parseRemovalHistory } from "./removalHistory";

const saved = { floorBlock: "9007199254740993000", headBlock: "9007199254740993100", headHash: `0x${"ab".repeat(32)}`,
  nextBlock: "9007199254740993084", nextHash: `0x${"cd".repeat(32)}` };
describe("public removal history cursor", () => {
  it("keeps exact heights above JS precision and strips unexpected fields", () => {
    expect(parseRemovalHistory({ ...saved, password: "discard" }, saved.floorBlock)).toEqual(saved);
    expect(moreRemovalHistory(saved)).toBe(true);
    expect(moreRemovalHistory({ ...saved, nextBlock: saved.floorBlock })).toBe(false);
  });
  it("accepts old records without a cursor", () => {
    expect(parseRemovalHistory(undefined, "1000")).toBeUndefined();
    expect(moreRemovalHistory(undefined)).toBe(false);
  });
  it.each([
    null, {}, { ...saved, floorBlock: "0" }, { ...saved, nextBlock: "1" },
    { ...saved, nextBlock: "18446744073709551616" }, { ...saved, nextBlock: "1e9" },
    { ...saved, headBlock: "09007199254740993100" }, { ...saved, headHash: "not a hash" },
    { ...saved, nextHash: "" }, { ...saved, headBlock: saved.floorBlock },
  ])("rejects malformed or out-of-range saved progress: %j", (bad) => {
    expect(() => parseRemovalHistory(bad, saved.floorBlock)).toThrow();
  });
});
