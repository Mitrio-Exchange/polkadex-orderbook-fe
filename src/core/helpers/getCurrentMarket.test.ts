import { describe, it, expect } from "vitest";

import { getCurrentMarket } from "./getCurrentMarket";

const m = (id: string, name: string) => ({ id, name }) as never;
const WETH = m("WETH-1", "WETH/USDT");
const ETH = m("ETH-1", "ETH/USDT");
const PDEX = m("PDEX-1", "PDEX/USDT");

describe("getCurrentMarket", () => {
  it("finds by id and by name in any punctuation", () => {
    const list = [PDEX, ETH];
    expect(getCurrentMarket(list, "PDEX-1")).toBe(PDEX);
    for (const name of ["PDEXUSDT", "PDEX/USDT", "pdex-usdt", "pdexusdt"]) {
      expect(getCurrentMarket(list, name)).toBe(PDEX);
    }
  });

  it("does not let ETHUSDT open WETH/USDT", () => {
    // Substring matching: "wethusdt".includes("ethusdt"). WETH listed first is
    // enough to send every ETH link to the wrong market.
    expect(getCurrentMarket([WETH, ETH], "ETHUSDT")).toBe(ETH);
    expect(getCurrentMarket([WETH], "ETHUSDT")).toBeUndefined();
  });

  it("says NOT FOUND for an unknown market instead of opening the first one", () => {
    // The old fallback was markets[0]: a stale link opened a different market,
    // fully tradeable, under a URL that named another.
    expect(getCurrentMarket([PDEX, ETH], "DOTUSDT")).toBeUndefined();
    expect(getCurrentMarket([PDEX], "USDT")).toBeUndefined();
  });

  it("returns undefined for no list or no query", () => {
    expect(getCurrentMarket([], "PDEXUSDT")).toBeUndefined();
    expect(getCurrentMarket([PDEX], null)).toBeUndefined();
    expect(getCurrentMarket([PDEX], "")).toBeUndefined();
    expect(getCurrentMarket([PDEX], "///")).toBeUndefined();
  });
});
