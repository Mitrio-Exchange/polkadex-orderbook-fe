// @vitest-environment node
import { describe, expect, it } from "vitest";
import { ss58 } from "@/venue/codec";
import { assertRemovalFeeReview, removalFeeFresh, REMOVAL_FEE_MAX_AGE_MS, type RemovalFeeQuote } from "./removalFee";

const now = 100_000;
const quote = (): RemovalFeeQuote => ({
  main: `0x${"11".repeat(32)}`, proxy: `0x${"22".repeat(32)}`, genesisHash: `0x${"33".repeat(32)}`,
  venueId: 0, callHex: "0x0102", specVersion: "1", transactionVersion: "1", fee: "9007199254740993001",
  symbol: "UNIT", decimals: 12, tokenSource: "settings", quotedAt: now,
});
describe("removal fee review", () => {
  it("keeps exact amounts above JS precision and permits a lower fresh estimate", () => {
    const q = quote();
    expect(() => assertRemovalFeeReview(q, { ...q, fee: "9007199254740993000", main: ss58(q.main) }, now)).not.toThrow();
    expect(() => assertRemovalFeeReview(q, { ...q, fee: "9007199254740993002" }, now)).toThrow();
  });
  it.each([
    { main: `0x${"44".repeat(32)}` }, { proxy: `0x${"44".repeat(32)}` }, { genesisHash: `0x${"44".repeat(32)}` },
    { venueId: 1 }, { callHex: "0x0103" }, { specVersion: "2" }, { transactionVersion: "2" },
    { symbol: "OTHER" }, { decimals: 10 }, { fee: "-1" }, { fee: "1e9" }, { fee: (2n ** 128n).toString() },
  ])("requires a new review when binding or units change: %j", (change) => {
    expect(() => assertRemovalFeeReview(quote(), { ...quote(), ...change }, now)).toThrow();
  });
  it("expires at one minute, rejects clock rollback and missing review", () => {
    expect(removalFeeFresh(quote(), now + REMOVAL_FEE_MAX_AGE_MS - 1)).toBe(true);
    expect(removalFeeFresh(quote(), now + REMOVAL_FEE_MAX_AGE_MS)).toBe(false);
    expect(removalFeeFresh(quote(), now - 1)).toBe(false);
    expect(() => assertRemovalFeeReview(undefined as never, quote(), now)).toThrow();
    expect(() => assertRemovalFeeReview({ ...quote(), quotedAt: now - REMOVAL_FEE_MAX_AGE_MS }, quote(), now)).toThrow();
  });
});
