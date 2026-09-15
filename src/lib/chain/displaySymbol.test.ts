import { describe, expect, it } from "vitest";

import { CHAIN } from "@/config/brand";
import * as displayModule from "./displaySymbol";
import {
  displayPair,
  displaySymbol,
  isMappingActive,
  nativeSymbol,
} from "./displaySymbol";

describe("displaySymbol", () => {
  it("shows the new symbol for the native token", () => {
    expect(displaySymbol(CHAIN.nativeAssetId)).toBe(CHAIN.nativeSymbol);
  });

  it("does NOT rewrite anything else", () => {
    /*
      The rename is the native token only. USDT is USDT on both sides of it, and
      a mapping that touched other assets would relabel someone's holdings.
    */
    for (const t of ["USDT", "USDC", "WETH", "DOT"]) {
      expect(displaySymbol(t)).toBe(t);
    }
  });

  it("normalises casing, because the engine is not consistent", () => {
    // Assets arrive as PDEX from some queries and pdex from others. Without
    // this the UI shows two spellings of one token.
    expect(displaySymbol("pdex")).toBe(CHAIN.nativeSymbol);
    expect(displaySymbol("  PDEX  ")).toBe(CHAIN.nativeSymbol);
  });

  it("returns an empty string rather than the word undefined", () => {
    // This feeds labels. "undefined/USDT" is the class of bug tickerDisplay
    // exists to prevent.
    expect(displaySymbol(undefined)).toBe("");
    expect(displaySymbol(null)).toBe("");
    expect(displaySymbol("")).toBe("");
  });

  it("has NO inverse, by construction", () => {
    /*
      The safety property of this module. Values travelling to the engine must
      be raw ids, and the way to guarantee nobody maps one back is that there is
      no function to call.

      If an `undisplaySymbol` ever appears, something is sending a display
      string to the chain.
    */
    // A namespace import, not require() - this suite runs as ESM.
    const api = Object.keys(displayModule);
    expect(api).not.toContain("undisplaySymbol");
    expect(api).not.toContain("toAssetId");
    expect(api).not.toContain("parseSymbol");
  });
});

describe("displayPair", () => {
  it("maps only the native side of a pair", () => {
    expect(displayPair(CHAIN.nativeAssetId, "USDT")).toBe(`${CHAIN.nativeSymbol}/USDT`);
    expect(displayPair("USDC", "USDT")).toBe("USDC/USDT");
  });

  it("maps the native token on either side", () => {
    expect(displayPair("USDT", CHAIN.nativeAssetId)).toBe(`USDT/${CHAIN.nativeSymbol}`);
  });

  it("survives a missing half without printing a stray separator", () => {
    expect(displayPair("USDT", null)).toBe("USDT");
    expect(displayPair(null, "USDT")).toBe("USDT");
    expect(displayPair(null, null)).toBe("");
  });

  it("takes a custom separator for tight spaces", () => {
    expect(displayPair("PDEX", "USDT", "-")).toBe(`${CHAIN.nativeSymbol}-USDT`);
  });
});

describe("the mapping's own lifetime", () => {
  it("is active while the chain has not caught up", () => {
    expect(isMappingActive()).toBe(true);
  });

  it("tells us the day this module becomes dead code", () => {
    /*
      When the runtime and the engine rename the asset, CHAIN.nativeAssetId
      becomes AKSUM, isMappingActive() goes false, and every function here is an
      identity. This assertion is what makes that visible instead of leaving a
      no-op mapping in the render path forever.
    */
    if (!isMappingActive()) {
      throw new Error(
        "CHAIN.nativeAssetId now equals nativeSymbol - delete src/lib/chain/displaySymbol.ts and its call sites"
      );
    }
    expect(nativeSymbol()).toBe(CHAIN.nativeSymbol);
  });
});
