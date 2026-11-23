import { describe, expect, it } from "vitest";

/*
  The core and the pure modules sit under the screens. One that imports a feature ties the data
  layer to a screen (review of #41: useCreateOrder imported the Simple view's messages). Every
  module in src/core and src/lib is read as text, and none may import from src/features.
*/
const SOURCES = import.meta.glob<string>(
  ["/src/core/**/*.{ts,tsx}", "/src/lib/**/*.{ts,tsx}", "!/src/**/*.test.{ts,tsx}"],
  { query: "?raw", import: "default", eager: true }
);
const FEATURE_IMPORT = /from\s+["'](?:@\/features\/|(?:\.\.?\/)+(?:\.\.\/)*features\/)/;

describe("the core and lib layers", () => {
  it("reads the modules it checks, and would see a feature import", () => {
    expect(Object.keys(SOURCES)).toContain("/src/core/hooks/useCreateOrder.ts");
    expect(Object.keys(SOURCES)).toContain("/src/lib/trade/orderFailure.ts");
    expect(`import { x } from "@/features/simpleTrade/messages";`).toMatch(FEATURE_IMPORT);
    expect(`import { x } from "../../features/simpleTrade/messages";`).toMatch(FEATURE_IMPORT);
    expect(`import { x } from "@/lib/trade/orderFailure";`).not.toMatch(FEATURE_IMPORT);
  });

  it("import nothing from a feature", () => {
    const offenders = Object.entries(SOURCES).filter(([, source]) => FEATURE_IMPORT.test(source)).map(([path]) => path);
    expect(offenders).toEqual([]);
  });
});
