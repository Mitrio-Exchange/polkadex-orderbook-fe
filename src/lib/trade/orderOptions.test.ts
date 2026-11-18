import { describe, expect, it } from "vitest";
import { ORDER_OPTIONS as O } from "@/copy/orderOptions";
import { orderResultText, settleOptions } from "./orderOptions";

describe("a limit order's options", () => {
  it("are good till cancelled and not post-only unless chosen", () => {
    expect(settleOptions({})).toEqual({ tif: "gtc", postOnly: false });
  });

  it("drop post-only from an order that cannot rest (api.md section 5.1)", () => {
    expect(settleOptions({ tif: "ioc", postOnly: true })).toEqual({ tif: "ioc", postOnly: false });
    expect(settleOptions({ tif: "fok", postOnly: true })).toEqual({ tif: "fok", postOnly: false });
    expect(settleOptions({ tif: "gtc", postOnly: true })).toEqual({ tif: "gtc", postOnly: true });
  });
});

describe("what an order did, in words", () => {
  it("says an order that traded nothing and rests nowhere was cancelled, not placed", () => {
    expect(orderResultText("none")).toBe(O.result.none);
    expect(orderResultText("resting")).toBe("Order placed");
    expect(orderResultText("part")).toMatch(/rest was cancelled/);
  });
});
