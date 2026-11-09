import { describe, expect, it, vi } from "vitest";
import { loadTradeView, saveTradeView, TRADE_VIEW_KEY } from "./viewPreference";

describe("the local trading-view preference", () => {
  it.each([null, "", "advanced", "PRO", '{"view":"pro"}'])("defaults to Simple for %s", (value) => {
    expect(loadTradeView(() => ({ getItem: () => value }))).toEqual({ view: "simple", failed: false });
  });
  it.each(["simple", "pro"] as const)("reads and writes only %s", (view) => {
    expect(loadTradeView(() => ({ getItem: () => view }))).toEqual({ view, failed: false });
    const setItem = vi.fn(); expect(saveTradeView(view, () => ({ setItem }))).toBe(true);
    expect(setItem).toHaveBeenCalledTimes(1); expect(setItem).toHaveBeenCalledWith(TRADE_VIEW_KEY, view);
  });
  it("handles a blocked storage getter, failed read and quota error", () => {
    const blocked = () => { throw new Error("blocked"); };
    expect(loadTradeView(blocked)).toEqual({ view: "simple", failed: true });
    expect(loadTradeView(() => ({ getItem: blocked }))).toEqual({ view: "simple", failed: true });
    expect(saveTradeView("pro", blocked)).toBe(false);
    expect(saveTradeView("pro", () => ({ setItem: blocked }))).toBe(false);
  });
});
