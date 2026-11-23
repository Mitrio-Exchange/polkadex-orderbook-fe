import { describe, expect, it } from "vitest";
import { ORDER_OPTIONS as O } from "@/copy/orderOptions";
import { expiryAt, orderResult, orderResultText, requestOptions, settleOptions } from "./orderOptions";

describe("a limit order's options", () => {
  it("are good until cancelled and not post only unless chosen", () => {
    expect(settleOptions({})).toEqual({ tif: "gtc", postOnly: false, expiry: "never" });
  });

  it("drop post-only and the expiry from an order that cannot rest (api.md section 5.1)", () => {
    expect(settleOptions({ tif: "ioc", postOnly: true, expiry: "1h" })).toEqual({ tif: "ioc", postOnly: false, expiry: "never" });
    expect(settleOptions({ tif: "fok", postOnly: true })).toEqual({ tif: "fok", postOnly: false, expiry: "never" });
    expect(settleOptions({ tif: "gtc", postOnly: true, expiry: "1d" })).toEqual({ tif: "gtc", postOnly: true, expiry: "1d" });
  });

  it("count an expiry from the moment the order is sent, in Unix milliseconds", () => {
    const now = 1_800_000_000_000;
    expect(expiryAt("never", now)).toBeNull();
    expect(expiryAt("10m", now)).toBe(now + 600_000);
    expect(expiryAt("7d", now)).toBe(now + 604_800_000);
    expect(requestOptions({ tif: "gtc", expiry: "1h" }, now)).toEqual({ tif: "gtc", postOnly: false, expiresAtMs: now + 3_600_000 });
    expect(requestOptions({ tif: "ioc", expiry: "1h" }, now)).toEqual({ tif: "ioc", postOnly: false, expiresAtMs: null });
  });
});

describe("what an order did, in words", () => {
  it("says an order that traded nothing and rests nowhere was cancelled, not placed", () => {
    expect(orderResultText("none")).toBe(O.result.none);
    expect(orderResultText("none")).not.toBe(O.result.resting);
    expect(orderResultText("resting")).toBe(O.result.resting);
    expect(orderResultText("part")).toBe(O.result.part);
  });

  it("says a resting order that already traded some is part done, the rest waiting (review of #44)", () => {
    expect(orderResult({ outcome: "resting", base: "0.25" })).toBe("restingPart");
    // Positive twin: a resting order that traded nothing is placed.
    expect(orderResult({ outcome: "resting", base: "0" })).toBe("resting");
    expect(orderResult({ outcome: "none", base: "0" })).toBe("none");
    expect(orderResult({ outcome: "part", base: "0.25" })).toBe("part");
  });
});
