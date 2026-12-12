import { describe, it, expect } from "vitest";

import { parseFavourites, toggleFavourite, favouriteLabel } from "./favourites";

/*
 * The value under test comes out of the user's own localStorage, which means it
 * can be anything and there is no server to blame. The old read was a bare
 * JSON.parse inside the profile provider, so a corrupt value did not degrade a
 * feature - it stopped the app rendering, with the bad data sitting in the one
 * place the user cannot reach without the app.
 */

describe("parseFavourites", () => {
  it("reads a normal list", () => {
    expect(parseFavourites('["PDEX-2","WETH-1"]')).toEqual(["PDEX-2", "WETH-1"]);
  });

  it("returns empty for nothing stored", () => {
    expect(parseFavourites(null)).toEqual([]);
    expect(parseFavourites(undefined)).toEqual([]);
    expect(parseFavourites("")).toEqual([]);
  });

  it("does not throw on corrupt JSON", () => {
    // The failure that took the provider down. A tab closed mid-write is enough.
    expect(() => parseFavourites('["PDEX-2"')).not.toThrow();
    expect(parseFavourites('["PDEX-2"')).toEqual([]);
    expect(parseFavourites("{not json")).toEqual([]);
  });

  it("rejects valid JSON of the wrong shape", () => {
    /*
      The quieter bug. `JSON.parse('"PDEX-2"')` is a STRING, and
      "PDEX-2".includes("PDEX") is true - so a string passes as a list and marks
      the wrong markets as favourite. Then the toggle spreads it and writes back
      one entry per character.
    */
    expect(parseFavourites('"PDEX-2"')).toEqual([]);
    expect(parseFavourites("42")).toEqual([]);
    expect(parseFavourites("null")).toEqual([]);
    expect(parseFavourites('{"a":1}')).toEqual([]);
  });

  it("drops unusable entries inside an otherwise valid list", () => {
    // A null or a number would survive includes() and be written back, so the
    // list degrades a little further on every toggle.
    expect(parseFavourites('["PDEX-2",null,3,"","WETH-1"]')).toEqual(["PDEX-2", "WETH-1"]);
  });
});

describe("toggleFavourite", () => {
  it("adds when absent and removes when present", () => {
    expect(toggleFavourite([], "PDEX-2")).toEqual(["PDEX-2"]);
    expect(toggleFavourite(["PDEX-2"], "PDEX-2")).toEqual([]);
  });

  it("leaves the others alone", () => {
    expect(toggleFavourite(["A", "B", "C"], "B")).toEqual(["A", "C"]);
  });

  it("never mutates the input", () => {
    // The provider holds this in state; mutating it would update the array
    // without re-rendering, so the star would not change until something else
    // did.
    const before = ["A"];
    const after = toggleFavourite(before, "B");
    expect(before).toEqual(["A"]);
    expect(after).not.toBe(before);
  });

  it("ignores an empty market id rather than storing one", () => {
    expect(toggleFavourite(["A"], "")).toEqual(["A"]);
  });

  it("round-trips through parseFavourites", () => {
    // What is written must be readable, which is the only property that makes
    // persistence worth having.
    const next = toggleFavourite(parseFavourites('["A"]'), "B");
    expect(parseFavourites(JSON.stringify(next))).toEqual(["A", "B"]);
  });
});

describe("favouriteLabel", () => {
  it("announces the action, not the state", () => {
    // A screen reader user needs to know what pressing it does. "Favourite" is
    // a state; "Add to favourites" is a button.
    expect(favouriteLabel(false, "PDEX-2")).toBe("Add PDEX-2 to favourites");
    expect(favouriteLabel(true, "PDEX-2")).toBe("Remove PDEX-2 from favourites");
  });
});

it("keeps favourite action wording in the copy decks", () => {
  const sources = import.meta.glob<string>("./favourites.ts", { query: "?raw", import: "default", eager: true });
  expect(sources["./favourites.ts"]).not.toMatch(/(?:from|to) favourites`/);
});
