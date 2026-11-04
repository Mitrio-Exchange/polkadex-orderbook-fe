import { describe, expect, it } from "vitest";
import { buildDeviceScope, deviceAmountText } from "./deviceScope";

const input = {
  market: "native-local:7", quoteDecimals: 6, perOrder: "1000", rolling: "5000",
  block: 1000, dailyWindow: 7200,
};

describe("the permissions a beginner reviews", () => {
  it("uses exact quote units, one market and an explicit expiry", () => {
    expect(buildDeviceScope(input)).toEqual({
      markets: ["native_local:7"], max_order_notional: "1000000000",
      daily_notional: "5000000000", expires_at: 649000,
    });
  });
  it.each([
    { market: "" }, { market: "bad-market" }, { quoteDecimals: -1 },
    { quoteDecimals: 39 }, { perOrder: "0" }, { perOrder: "NaN" },
    { perOrder: "1.0000001" }, { rolling: "10" }, { dailyWindow: 0 },
    { block: Number.MAX_SAFE_INTEGER }, { perOrder: "340282366920938463463374607431768211456" },
  ])("refuses invalid or unbounded permissions: %j", (change) => {
    expect(() => buildDeviceScope({ ...input, ...change })).toThrow();
  });
  it("does not round a large amount through a float", () => {
    expect(buildDeviceScope({ ...input, perOrder: "9007199254740993.123456", rolling: "9007199254740994" }).max_order_notional)
      .toBe("9007199254740993123456");
  });
  it("shows every approved unit, including tiny and large limits", () => {
    expect(deviceAmountText("1", 24)).toBe("0.000000000000000000000001");
    expect(deviceAmountText("9007199254740993123456", 6)).toBe("9,007,199,254,740,993.123456");
  });
});
