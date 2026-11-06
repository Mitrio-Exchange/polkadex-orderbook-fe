import { describe, expect, it } from "vitest";
import { fundingShortfall, fundingState, readFundingDraft, fundingContext } from "./fundingDraft";

const context = { mainAddress: "wallet-a", genesisHash: "0xchain", venueId: 0, pallet: "VenueSettlement" };
describe("an Add funds suggestion, never a transfer instruction", () => {
  it("accepts the backend's u128 local asset ID and rejects overflow", () => {
    const assetId = `local:${(1n << 128n) - 1n}`;
    expect(readFundingDraft(fundingState(context, assetId, "1"), context)?.assetId).toBe(assetId);
    expect(fundingState(context, `local:${1n << 128n}`, "1")).toBeUndefined();
  });
  it.each([
    ["30", "0", "30"], ["30", "12.3", "17.7"], [".5", "0.2", "0.3"],
    ["9007199254740993.000000000001", "9007199254740993", "0.000000000001"],
    ["30", "30", null], ["30", "50", null], ["bad", "0", null], ["", "0", null],
    ["30", null, null], ["30", "NaN", null], ["-1", "0", null], ["1e8", "0", null],
  ])("finds the exact shortfall for %s against %s", (amount, available, expected) => {
    expect(fundingShortfall(amount, available)).toBe(expected);
  });
  it("carries only a coin and exact amount scoped to the wallet and deployment", () => {
    const state = fundingState(context, "local:7", "17.7");
    expect(readFundingDraft(state, context)).toEqual({ version: 1, ...context, assetId: "local:7", amount: "17.7" });
    expect(readFundingDraft(fundingState(context, "native", null), context)?.amount).toBeNull();
    expect(fundingState(null, "native", "1")).toBeUndefined();
    expect(fundingContext("", context)).toBeNull();
  });
  it.each(["mainAddress", "genesisHash", "venueId", "pallet"] as const)("rejects another %s", (key) => {
    expect(readFundingDraft(fundingState(context, "native", "1"), { ...context, [key]: key === "venueId" ? 3 : "other" })).toBeNull();
  });
  it.each([null, {}, { addFunds: null }, { addFunds: { ...context, version: 99, assetId: "native", amount: "1" } },
    ...["-1", "0", "1e9", "<script>", "9".repeat(101)].map((amount) => ({ addFunds: { ...context, version: 1, assetId: "native", amount } })),
    { addFunds: { ...context, version: 1, assetId: "wrong", amount: "1" } },
  ])("ignores malformed navigation state %#", (state) => {
    expect(readFundingDraft(state, context)).toBeNull();
  });
});
